import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { uploadPdf } from "../api/client";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const overlayStyle = {
  position: "fixed",
  top: 48,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 50,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "rgba(0,0,0,0.84)",
  backdropFilter: "blur(8px)",
};

const panelStyle = {
  width: "92%",
  maxWidth: 980,
  maxHeight: "calc(100vh - 132px)",
  overflow: "auto",
  border: "4px solid #000",
  background: "#fff",
  boxShadow: "8px 8px 0 rgba(0,0,0,1)",
  padding: 14,
  color: "#000",
};

function toSafePage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.floor(parsed));
}

function normalizeRoomId(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

export default function PDFStudyPanel({
  socket,
  roomId,
  initialSharedPdf,
  onClose,
  isFullscreen = false,
}) {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [pendingUrl, setPendingUrl] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [mode, setMode] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [numPages, setNumPages] = useState(0);

  const canvasRef = useRef(null);
  const pdfDocRef = useRef(null);
  const suppressSyncRef = useRef(false);

  useEffect(() => {
    const localRoomId = normalizeRoomId(roomId);
    const incomingRoomId = normalizeRoomId(initialSharedPdf?.roomId);
    const incomingUrl =
      typeof initialSharedPdf?.url === "string"
        ? initialSharedPdf.url.trim()
        : "";
    if (!localRoomId || !incomingUrl || incomingRoomId !== localRoomId) return;

    suppressSyncRef.current = true;
    setError("");
    setPendingUrl(null);
    setMode("shared");
    setPdfUrl(incomingUrl);
    setPage(toSafePage(initialSharedPdf?.page || 1));
  }, [initialSharedPdf, roomId]);

  const onFilePicked = useCallback(async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("Please select a PDF file.");
      return;
    }

    try {
      setUploading(true);
      setError("");
      const result = await uploadPdf(file);
      setPendingUrl(result.url);
      setMode(null);
    } catch (uploadError) {
      console.error("[pdf-debug][ui] upload failed", {
        roomId,
        message: uploadError?.message,
      });
      setError(uploadError.message || "Upload failed.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }, []);

  const openPrivately = useCallback(() => {
    if (!pendingUrl) return;
    setMode("private");
    setPdfUrl(pendingUrl);
    setPage(1);
  }, [pendingUrl]);

  const shareWithPartner = useCallback(() => {
    if (!pendingUrl || !socket || !roomId) return;
    const normalizedRoomId = normalizeRoomId(roomId);
    setMode("shared");
    setPdfUrl(pendingUrl);
    setPage(1);
    socket.emit("pdf-uploaded", { roomId: normalizedRoomId, url: pendingUrl });
  }, [pendingUrl, roomId, socket]);

  useEffect(() => {
    if (!socket || !roomId) return;
    const localRoomId = normalizeRoomId(roomId);

    const onPdfUploaded = (payload = {}) => {
      if (normalizeRoomId(payload.roomId) !== localRoomId || !payload.url)
        return;
      setError("");
      setPendingUrl(null);
      setMode("shared");
      setPdfUrl(payload.url);
      suppressSyncRef.current = true;
      setPage(1);
    };

    const onPdfChange = (payload = {}) => {
      if (normalizeRoomId(payload.roomId) !== localRoomId) return;
      suppressSyncRef.current = true;
      setPage(toSafePage(payload.page));
    };

    socket.on("pdf-uploaded", onPdfUploaded);
    socket.on("pdf-change", onPdfChange);

    return () => {
      socket.off("pdf-uploaded", onPdfUploaded);
      socket.off("pdf-change", onPdfChange);
    };
  }, [roomId, socket]);

  useEffect(() => {
    if (!socket || !roomId || mode !== "shared" || !pdfUrl) return;
    const normalizedRoomId = normalizeRoomId(roomId);
    if (suppressSyncRef.current) {
      suppressSyncRef.current = false;
      return;
    }
    socket.emit("pdf-change", { roomId: normalizedRoomId, page });
  }, [mode, page, pdfUrl, roomId, socket]);

  useEffect(() => {
    let cancelled = false;
    let task = null;

    async function loadPdf() {
      if (!pdfUrl) {
        setNumPages(0);
        pdfDocRef.current = null;
        return;
      }
      try {
        setLoading(true);
        setError("");
        task = getDocument(pdfUrl);
        const doc = await task.promise;
        if (cancelled) {
          doc.destroy();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages || 0);
        setPage((current) =>
          Math.min(Math.max(current, 1), Math.max(1, doc.numPages || 1)),
        );
      } catch (loadError) {
        if (!cancelled) {
          console.error("[pdf-debug][ui] pdf load failed", {
            roomId,
            pdfUrl,
            message: loadError?.message,
          });
          setError("Failed to load PDF.");
          setNumPages(0);
          pdfDocRef.current = null;
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPdf();

    return () => {
      cancelled = true;
      if (task?.destroy) task.destroy();
    };
  }, [pdfUrl]);

  useEffect(() => {
    let cancelled = false;

    async function renderPage() {
      if (!pdfDocRef.current || !canvasRef.current || !numPages) return;

      const safePage = Math.min(Math.max(page, 1), numPages);
      const pdfPage = await pdfDocRef.current.getPage(safePage);
      const viewport = pdfPage.getViewport({ scale: 1.3 });
      const canvas = canvasRef.current;
      const context = canvas.getContext("2d");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await pdfPage.render({ canvasContext: context, viewport }).promise;
      if (cancelled) return;
    }

    renderPage().catch(() => {
      if (!cancelled) setError("Failed to render page.");
    });

    return () => {
      cancelled = true;
    };
  }, [numPages, page]);

  const canGoPrev = page > 1;
  const canGoNext = numPages > 0 && page < numPages;

  return (
    <div
      style={{ ...overlayStyle, top: isFullscreen ? 0 : 48 }}
      onClick={(event) => event.target === event.currentTarget && onClose?.()}>
      <div
        style={panelStyle}
        className="feature-mobile-compact font-pixel">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 10,
            borderBottom: "4px solid #000",
            paddingBottom: 8,
          }}>
          <div>
            <h3
              className="font-pixel"
              style={{
                margin: 0,
                fontSize: 14,
                color: "#000",
                textTransform: "uppercase",
              }}>
              Study PDF
            </h3>
            <div
              className="font-pixel"
              style={{ marginTop: 6, fontSize: 9, color: "rgba(0,0,0,0.6)" }}>
              Upload once, then choose private view or synchronized shared mode.
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              className="bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs w-9 h-9 flex items-center justify-center hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
              onClick={() => setIsHelpOpen(true)}
              aria-label="Open study help"
              title="How to use study room">
              ?
            </button>
            <button
              className="font-pixel"
              onClick={onClose}
              style={{
                border: "3px solid #000",
                background: "red",
                color: "#000",
                fontSize: 10,
                padding: "8px 10px",
                boxShadow: "2px 2px 0 rgba(0,0,0,1)",
                cursor: "pointer",
              }}>
              Close
            </button>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
            marginBottom: 14,
          }}>
          <label
            className="font-pixel"
            style={{
              border: "3px solid #000",
              background: "#4CA8FF",
              color: "#fff",
              textTransform: "uppercase",
              padding: "8px 10px",
              fontSize: 10,
              boxShadow: "2px 2px 0 rgba(0,0,0,1)",
              cursor: uploading ? "not-allowed" : "pointer",
              opacity: uploading ? 0.7 : 1,
            }}>
            {uploading ? "Uploading…" : "Upload PDF"}
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={onFilePicked}
              disabled={uploading}
              hidden
            />
          </label>

          {pendingUrl && (
            <>
              <button
                className="font-pixel"
                onClick={openPrivately}
                style={{
                  border: "3px solid #000",
                  background: "#FFD12B",
                  color: "#000",
                  textTransform: "uppercase",
                  padding: "8px 10px",
                  fontSize: 10,
                  boxShadow: "2px 2px 0 rgba(0,0,0,1)",
                  cursor: "pointer",
                }}>
                Open for me only
              </button>
              <button
                className="font-pixel"
                onClick={shareWithPartner}
                style={{
                  border: "3px solid #000",
                  background: "#3B82F6",
                  color: "#fff",
                  textTransform: "uppercase",
                  padding: "8px 10px",
                  fontSize: 10,
                  boxShadow: "2px 2px 0 rgba(0,0,0,1)",
                  cursor: "pointer",
                }}>
                Share with partner
              </button>
            </>
          )}

          {mode && (
            <span
              className="font-pixel"
              style={{ fontSize: 10, color: "rgba(0,0,0,0.75)" }}>
              Mode: {mode === "private" ? "Private" : "Shared"}
            </span>
          )}
        </div>

        {error && (
          <div
            style={{
              marginBottom: 10,
              border: "3px solid #000",
              background: "#FCA5A5",
              color: "#7f1d1d",
              padding: "8px 10px",
              fontSize: 11,
              fontFamily: "Space Grotesk, sans-serif",
            }}>
            {error}
          </div>
        )}

        {pdfUrl && (
          <>
            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                marginBottom: 10,
              }}>
              <button
                className="font-pixel"
                disabled={!canGoPrev}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                style={{
                  border: "3px solid #000",
                  background: canGoPrev ? "#ffffff" : "#f3f4f6",
                  color: canGoPrev ? "#000" : "rgba(0,0,0,0.35)",
                  fontSize: 10,
                  padding: "7px 9px",
                  boxShadow: canGoPrev ? "2px 2px 0 rgba(0,0,0,1)" : "none",
                  cursor: canGoPrev ? "pointer" : "not-allowed",
                }}>
                Previous
              </button>
              <button
                className="font-pixel"
                disabled={!canGoNext}
                onClick={() =>
                  setPage((value) => Math.min(numPages, value + 1))
                }
                style={{
                  border: "3px solid #000",
                  background: canGoNext ? "#ffffff" : "#f3f4f6",
                  color: canGoNext ? "#000" : "rgba(0,0,0,0.35)",
                  fontSize: 10,
                  padding: "7px 9px",
                  boxShadow: canGoNext ? "2px 2px 0 rgba(0,0,0,1)" : "none",
                  cursor: canGoNext ? "pointer" : "not-allowed",
                }}>
                Next
              </button>
              <span
                className="font-pixel"
                style={{ fontSize: 10, color: "rgba(0,0,0,0.7)" }}>
                Page {Math.min(page, Math.max(numPages, 1))} /{" "}
                {Math.max(numPages, 1)}
              </span>
              {loading && (
                <span
                  className="font-pixel"
                  style={{ fontSize: 10, color: "#3B82F6" }}>
                  Loading…
                </span>
              )}
            </div>

            <div
              style={{
                width: "100%",
                overflow: "auto",
                maxHeight: "62vh",
                border: "4px solid #000",
                background: "#f8fafc",
                padding: 10,
              }}>
              <canvas
                ref={canvasRef}
                style={{ width: "100%", height: "auto", display: "block" }}
              />
            </div>
          </>
        )}
      </div>

      {isHelpOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[13000] bg-ink/70 flex items-center justify-center p-4"
            onClick={(event) =>
              event.target === event.currentTarget && setIsHelpOpen(false)
            }>
            <div className="mobile-modal-panel max-w-2xl bg-cloud border-4 border-ink shadow-neo rounded-sm overflow-hidden md:max-h-[calc(100vh-120px)] md:overflow-y-auto">
              <div className="flex items-center justify-between px-4 py-3 bg-sunny border-b-4 border-ink">
                <h3 className="font-pixel text-ink text-xs">How to use</h3>
                <button
                  className="w-8 h-8 bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs flex items-center justify-center hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  onClick={() => setIsHelpOpen(false)}
                  aria-label="Close study help">
                  X
                </button>
              </div>

              <div className="px-4 py-4 space-y-3 bg-cloud font-sans text-ink text-sm leading-relaxed">
                <p>
                  1. Click <strong>Upload PDF</strong> and choose a file with{" "}
                  <strong>.pdf</strong> format.
                </p>
                <p>
                  2. If the file is not valid, you will see{" "}
                  <strong>Please select a PDF file.</strong>
                </p>
                <p>
                  3. After upload, choose <strong>Open for me only</strong> for
                  private mode or <strong>Share with partner</strong> for
                  synchronized shared mode.
                </p>
                <p>
                  4. Confirm the active state from the label{" "}
                  <strong>Mode: Private</strong> or{" "}
                  <strong>Mode: Shared</strong>.
                </p>
                <p>
                  5. Use <strong>Previous</strong> and <strong>Next</strong> to
                  move between pages and watch the counter{" "}
                  <strong>Page X / Y</strong>.
                </p>
                <p>
                  6. While document data is loading, the panel shows{" "}
                  <strong>Loading…</strong>.
                </p>
              </div>

              <div className="px-4 pb-4 pt-1 bg-cloud flex justify-end">
                <button
                  className="px-4 py-2 bg-sunny border-4 border-ink shadow-neo font-pixel text-ink text-[10px] hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  onClick={() => setIsHelpOpen(false)}>
                  Got it!
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
