import { useCallback, useEffect, useMemo, useRef } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";

const panelStyle = {
  position: "fixed",
  top: 48,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 50,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "rgba(0,0,0,0.66)",
  backdropFilter: "blur(6px)",
};

const boardShellStyle = {
  width: "94vw",
  maxWidth: 1320,
  height: "calc(100vh - 96px)",
  background: "#ffffff",
  border: "4px solid #000000",
  boxShadow: "8px 8px 0 rgba(0,0,0,1)",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
};

const toolbarStyle = {
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "12px 14px",
  borderBottom: "4px solid #000000",
  background: "rgba(76, 168, 255, 0.24)",
  flexShrink: 0,
};

const boardBodyStyle = {
  flex: 1,
  minHeight: 0,
  background: "#f8fafc",
};

const EMPTY_SCENE = {
  elements: [],
  files: {},
  appState: {
    viewBackgroundColor: "#ffffff",
    name: "Shared Whiteboard",
  },
};

function normalizeRoomId(roomId) {
  if (roomId === null || roomId === undefined) return "";
  return String(roomId).trim();
}

function normalizeBoardKey(boardKey) {
  if (typeof boardKey !== "string") return "whiteboard";
  const value = boardKey.trim().toLowerCase();
  if (!value) return "whiteboard";
  return value.slice(0, 24);
}

function throttle(fn, delay = 120) {
  let timeoutId = null;
  let latestArgs = null;

  return (...args) => {
    latestArgs = args;
    if (timeoutId) return;

    timeoutId = setTimeout(() => {
      timeoutId = null;
      if (latestArgs) {
        fn(...latestArgs);
        latestArgs = null;
      }
    }, delay);
  };
}

function createSceneSignature(scene = EMPTY_SCENE) {
  const elements = Array.isArray(scene.elements) ? scene.elements : [];
  const files =
    scene.files && typeof scene.files === "object" ? scene.files : {};
  const fileKeys = Object.keys(files).sort();

  const elementPart = elements
    .map(
      (element) =>
        `${element.id}:${element.version}:${element.versionNonce}:${element.isDeleted ? 1 : 0}`,
    )
    .join("|");

  const filePart = fileKeys
    .map((key) => {
      const file = files[key] || {};
      return `${key}:${file.version || 0}:${typeof file.dataURL === "string" ? file.dataURL.length : 0}`;
    })
    .join("|");

  return [
    scene.appState?.name || "",
    scene.appState?.viewBackgroundColor || "",
    elementPart,
    filePart,
  ].join("::");
}

function buildSharedScene(elements, appState, files, title) {
  return {
    elements: Array.isArray(elements) ? elements : [],
    files: files && typeof files === "object" ? files : {},
    appState: {
      name: appState?.name || title,
      viewBackgroundColor: appState?.viewBackgroundColor || "#ffffff",
    },
  };
}

function numericOrZero(value) {
  return Number.isFinite(value) ? value : 0;
}

function pickPreferredElement(currentElement, nextElement) {
  if (!currentElement) return nextElement;
  if (!nextElement) return currentElement;

  const currentVersion = numericOrZero(currentElement.version);
  const nextVersion = numericOrZero(nextElement.version);
  if (nextVersion !== currentVersion) {
    return nextVersion > currentVersion ? nextElement : currentElement;
  }

  const currentVersionNonce = numericOrZero(currentElement.versionNonce);
  const nextVersionNonce = numericOrZero(nextElement.versionNonce);
  if (nextVersionNonce !== currentVersionNonce) {
    return nextVersionNonce > currentVersionNonce
      ? nextElement
      : currentElement;
  }

  const currentUpdated = numericOrZero(currentElement.updated);
  const nextUpdated = numericOrZero(nextElement.updated);
  if (nextUpdated !== currentUpdated) {
    return nextUpdated > currentUpdated ? nextElement : currentElement;
  }

  return nextElement;
}

function mergeElementsByVersion(localElements = [], remoteElements = []) {
  const mergedById = new Map();
  const safeLocal = Array.isArray(localElements) ? localElements : [];
  const safeRemote = Array.isArray(remoteElements) ? remoteElements : [];

  for (const element of safeLocal) {
    const id = element?.id;
    if (!id) continue;
    mergedById.set(id, element);
  }

  for (const element of safeRemote) {
    const id = element?.id;
    if (!id) continue;
    const current = mergedById.get(id);
    mergedById.set(id, pickPreferredElement(current, element));
  }

  const mergedElements = [];
  const seen = new Set();

  for (const element of safeRemote) {
    const id = element?.id;
    if (!id || seen.has(id)) continue;
    const merged = mergedById.get(id);
    if (!merged) continue;
    mergedElements.push(merged);
    seen.add(id);
  }

  for (const element of safeLocal) {
    const id = element?.id;
    if (!id || seen.has(id)) continue;
    const merged = mergedById.get(id);
    if (!merged) continue;
    mergedElements.push(merged);
    seen.add(id);
  }

  return mergedElements;
}

export default function Whiteboard({
  socket,
  roomId,
  onClose,
  boardKey = "whiteboard",
  title = "Shared Whiteboard",
  isFullscreen = false,
}) {
  const excalidrawApiRef = useRef(null);
  const pendingSceneRef = useRef(null);
  const applyingRemoteSceneRef = useRef(false);
  const lastSceneSignatureRef = useRef("");
  const releaseRemoteLockRef = useRef(null);
  const normalizedRoomId = useMemo(() => normalizeRoomId(roomId), [roomId]);
  const normalizedBoardKey = useMemo(
    () => normalizeBoardKey(boardKey),
    [boardKey],
  );

  const applyScene = useCallback(
    (scene, { merge = false, resetHistory = false } = {}) => {
      const api = excalidrawApiRef.current;
      if (!api) {
        pendingSceneRef.current = {
          scene: scene || EMPTY_SCENE,
          options: { merge, resetHistory },
        };
        return;
      }

      const nextScene = scene || EMPTY_SCENE;
      const currentAppState = api.getAppState();
      const currentFiles = api.getFiles();
      const localElements = api.getSceneElementsIncludingDeleted();

      let nextElements;
      try {
        nextElements = merge
          ? reconcileElements(
              localElements,
              nextScene.elements || [],
              currentAppState,
            )
          : nextScene.elements || [];
      } catch (err) {
        console.error("[whiteboard] reconcileElements failed:", err);
        nextElements = nextScene.elements || [];
      }

      const nextFiles = merge
        ? { ...currentFiles, ...(nextScene.files || {}) }
        : nextScene.files || {};

      const nextAppState = {
        viewBackgroundColor:
          nextScene.appState?.viewBackgroundColor ||
          currentAppState.viewBackgroundColor ||
          "#ffffff",
        name: nextScene.appState?.name || title,
      };

      if (releaseRemoteLockRef.current) {
        clearTimeout(releaseRemoteLockRef.current);
      }

      try {
        applyingRemoteSceneRef.current = true;
        api.updateScene({
          elements: nextElements,
          files: nextFiles,
          appState: nextAppState,
        });

        if (resetHistory) {
          api.history.clear();
        }

        lastSceneSignatureRef.current = createSceneSignature({
          elements: nextElements,
          files: nextFiles,
          appState: nextAppState,
        });
      } catch (err) {
        console.error("[whiteboard] updateScene failed:", err);
        applyingRemoteSceneRef.current = false;
        releaseRemoteLockRef.current = null;
        return;
      }

      releaseRemoteLockRef.current = setTimeout(() => {
        applyingRemoteSceneRef.current = false;
        releaseRemoteLockRef.current = null;
      }, 0);
    },
    [title],
  );

  const emitSceneThrottled = useMemo(() => {
    return throttle((scene) => {
      if (!socket || !normalizedRoomId) return;

      socket?.emit("board:scene", {
        roomId: normalizedRoomId,
        board: normalizedBoardKey,
        scene,
      });
    }, 120);
  }, [socket, normalizedRoomId, normalizedBoardKey]);

  useEffect(() => {
    if (!socket || !normalizedRoomId) return undefined;

    const onBoardLoaded = (payload = {}) => {
      if (
        normalizeRoomId(payload.roomId) !== normalizedRoomId ||
        normalizeBoardKey(payload.board) !== normalizedBoardKey
      ) {
        return;
      }

      try {
        applyScene(payload.scene || EMPTY_SCENE, {
          merge: false,
          resetHistory: true,
        });
      } catch (err) {
        console.error("[whiteboard] failed to load board:", err);
      }
    };

    const onBoardScene = (payload = {}) => {
      if (
        normalizeRoomId(payload.roomId) !== normalizedRoomId ||
        normalizeBoardKey(payload.board) !== normalizedBoardKey ||
        !payload.scene
      )
        return;
      try {
        applyScene(payload.scene, { merge: true });
      } catch (err) {
        console.error("[whiteboard] failed to apply remote scene:", err);
      }
    };

    const onBoardCleared = (payload = {}) => {
      if (
        normalizeRoomId(payload.roomId) !== normalizedRoomId ||
        normalizeBoardKey(payload.board) !== normalizedBoardKey
      ) {
        return;
      }

      try {
        applyScene(
          {
            ...EMPTY_SCENE,
            appState: {
              ...EMPTY_SCENE.appState,
              name: title,
            },
          },
          { merge: false, resetHistory: true },
        );
      } catch (err) {
        console.error("[whiteboard] failed to clear board:", err);
      }
    };

    socket.on("load-board", onBoardLoaded);
    socket.on("board:scene", onBoardScene);
    socket.on("clear-board", onBoardCleared);
    socket.emit("load-board", {
      roomId: normalizedRoomId,
      board: normalizedBoardKey,
    });

    return () => {
      socket.off("load-board", onBoardLoaded);
      socket.off("board:scene", onBoardScene);
      socket.off("clear-board", onBoardCleared);
    };
  }, [applyScene, normalizedBoardKey, normalizedRoomId, socket, title]);

  useEffect(() => {
    return () => {
      if (releaseRemoteLockRef.current) {
        clearTimeout(releaseRemoteLockRef.current);
      }
      pendingSceneRef.current = null;
    };
  }, []);

  const handleChange = useCallback(
    (elements, appState, files) => {
      if (applyingRemoteSceneRef.current) {
        return;
      }

      const scene = buildSharedScene(elements, appState, files, title);
      const nextSignature = createSceneSignature(scene);
      if (nextSignature === lastSceneSignatureRef.current) {
        return;
      }

      lastSceneSignatureRef.current = nextSignature;
      emitSceneThrottled(scene);
    },
    [emitSceneThrottled, title],
  );

  const clearBoard = useCallback(() => {
    applyScene(
      {
        ...EMPTY_SCENE,
        appState: {
          ...EMPTY_SCENE.appState,
          name: title,
        },
      },
      { merge: false, resetHistory: true },
    );

    if (!socket || !normalizedRoomId) return;

    socket.emit("clear-board", {
      roomId: normalizedRoomId,
      board: normalizedBoardKey,
    });
  }, [applyScene, normalizedBoardKey, normalizedRoomId, socket, title]);

  return (
    <div
      style={{ ...panelStyle, top: isFullscreen ? 0 : 48 }}
      onClick={(event) => event.target === event.currentTarget && onClose?.()}>
      <div
        className="feature-mobile-compact"
        style={{
          ...boardShellStyle,
          height: isFullscreen ? "calc(100vh - 24px)" : "calc(100vh - 96px)",
        }}>
        <div style={toolbarStyle}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <strong
              className="font-pixel"
              style={{
                color: "#000",
                fontSize: 12,
                textTransform: "uppercase",
              }}>
              {title}
            </strong>
            <span style={{ color: "rgba(0,0,0,0.55)", fontSize: 12 }}>
              Shared live board for everyone in this room.
            </span>
          </div>

          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button
              onClick={clearBoard}
              className="font-pixel"
              style={{
                background: "#ffd12b",
                color: "#000000",
                border: "3px solid #000000",
                padding: "8px 10px",
                cursor: "pointer",
                fontSize: 10,
                textTransform: "uppercase",
                boxShadow: "2px 2px 0 rgba(0,0,0,1)",
              }}>
              Clear Board
            </button>
            <button
              onClick={onClose}
              className="font-pixel"
              style={{
                background: "#ef4444",
                color: "#ffffff",
                border: "3px solid #000000",
                padding: "8px 10px",
                cursor: "pointer",
                fontSize: 10,
                textTransform: "uppercase",
                boxShadow: "2px 2px 0 rgba(0,0,0,1)",
              }}>
              Close
            </button>
          </div>
        </div>

        <div style={boardBodyStyle}>
          <Excalidraw
            theme="light"
            initialData={{
              ...EMPTY_SCENE,
              appState: {
                ...EMPTY_SCENE.appState,
                name: title,
              },
            }}
            excalidrawAPI={(api) => {
              excalidrawApiRef.current = api;

              if (api && pendingSceneRef.current) {
                const pending = pendingSceneRef.current;
                pendingSceneRef.current = null;
                try {
                  applyScene(pending.scene, pending.options);
                } catch (err) {
                  console.error(
                    "[whiteboard] failed to apply pending scene:",
                    err,
                  );
                }
              }
            }}
            onChange={handleChange}
            UIOptions={{
              tools: {
                image: false,
              },
              canvasActions: {
                loadScene: false,
                saveToActiveFile: false,
              },
            }}
          />
        </div>
      </div>
    </div>
  );
}
