import { useCallback, useEffect, useRef, useState } from 'react';
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { uploadPdf } from '../api/client';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const overlayStyle = {
  position: 'fixed',
  top: 48,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 520,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'rgba(0,0,0,0.84)',
  backdropFilter: 'blur(8px)',
};

const panelStyle = {
  width: '92%',
  maxWidth: 980,
  maxHeight: '92vh',
  overflow: 'auto',
  borderRadius: 18,
  border: '1px solid rgba(56,189,248,0.35)',
  background: 'linear-gradient(180deg, rgba(15,23,42,0.98), rgba(2,6,23,0.98))',
  boxShadow: '0 24px 80px rgba(0,0,0,0.75)',
  padding: 18,
  color: '#e2e8f0',
};

function toSafePage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.floor(parsed));
}

function normalizeRoomId(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

export default function PDFStudyPanel({ socket, roomId, initialSharedPdf, onClose }) {
  const [pendingUrl, setPendingUrl] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [mode, setMode] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [numPages, setNumPages] = useState(0);

  const canvasRef = useRef(null);
  const pdfDocRef = useRef(null);
  const suppressSyncRef = useRef(false);

  useEffect(() => {
    const localRoomId = normalizeRoomId(roomId);
    const incomingRoomId = normalizeRoomId(initialSharedPdf?.roomId);
    const incomingUrl = typeof initialSharedPdf?.url === 'string' ? initialSharedPdf.url.trim() : '';
    if (!localRoomId || !incomingUrl || incomingRoomId !== localRoomId) return;

    console.log('[pdf-debug][ui] hydrating from initial shared payload', {
      localRoomId,
      incomingRoomId,
      incomingUrl,
      page: initialSharedPdf?.page,
    });

    suppressSyncRef.current = true;
    setError('');
    setPendingUrl(null);
    setMode('shared');
    setPdfUrl(incomingUrl);
    setPage(toSafePage(initialSharedPdf?.page || 1));
  }, [initialSharedPdf, roomId]);

  const onFilePicked = useCallback(async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Please select a PDF file.');
      return;
    }

    try {
      setUploading(true);
      setError('');
      console.log('[pdf-debug][ui] upload starting', {
        fileName: file.name,
        mimeType: file.type,
        size: file.size,
        roomId,
      });
      const result = await uploadPdf(file);
      console.log('[pdf-debug][ui] upload success', {
        roomId,
        url: result?.url,
      });
      setPendingUrl(result.url);
      setMode(null);
    } catch (uploadError) {
      console.error('[pdf-debug][ui] upload failed', {
        roomId,
        message: uploadError?.message,
      });
      setError(uploadError.message || 'Upload failed.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  }, []);

  const openPrivately = useCallback(() => {
    if (!pendingUrl) return;
    console.log('[pdf-debug][ui] opening private mode', { roomId, pendingUrl });
    setMode('private');
    setPdfUrl(pendingUrl);
    setPage(1);
  }, [pendingUrl]);

  const shareWithPartner = useCallback(() => {
    if (!pendingUrl || !socket || !roomId) return;
    const normalizedRoomId = normalizeRoomId(roomId);
    console.log('[pdf-debug][ui] emitting pdf-uploaded for shared mode', {
      roomId,
      normalizedRoomId,
      pendingUrl,
      socketId: socket.id,
    });
    setMode('shared');
    setPdfUrl(pendingUrl);
    setPage(1);
    socket.emit('pdf-uploaded', { roomId: normalizedRoomId, url: pendingUrl });
  }, [pendingUrl, roomId, socket]);

  useEffect(() => {
    if (!socket || !roomId) return;
    const localRoomId = normalizeRoomId(roomId);
    console.log('[pdf-debug][ui] attaching pdf socket listeners', {
      localRoomId,
      roomId,
      socketId: socket.id,
    });

    const onPdfUploaded = (payload = {}) => {
      console.log('[pdf-debug][ui] received pdf-uploaded', {
        localRoomId,
        payloadRoomId: payload.roomId,
        normalizedPayloadRoomId: normalizeRoomId(payload.roomId),
        hasUrl: Boolean(payload.url),
      });
      if (normalizeRoomId(payload.roomId) !== localRoomId || !payload.url) return;
      setError('');
      setPendingUrl(null);
      setMode('shared');
      setPdfUrl(payload.url);
      suppressSyncRef.current = true;
      setPage(1);
    };

    const onPdfChange = (payload = {}) => {
      console.log('[pdf-debug][ui] received pdf-change', {
        localRoomId,
        payloadRoomId: payload.roomId,
        normalizedPayloadRoomId: normalizeRoomId(payload.roomId),
        page: payload.page,
      });
      if (normalizeRoomId(payload.roomId) !== localRoomId) return;
      suppressSyncRef.current = true;
      setPage(toSafePage(payload.page));
    };

    socket.on('pdf-uploaded', onPdfUploaded);
    socket.on('pdf-change', onPdfChange);

    return () => {
      console.log('[pdf-debug][ui] detaching pdf socket listeners', { localRoomId, socketId: socket.id });
      socket.off('pdf-uploaded', onPdfUploaded);
      socket.off('pdf-change', onPdfChange);
    };
  }, [roomId, socket]);

  useEffect(() => {
    if (!socket || !roomId || mode !== 'shared' || !pdfUrl) return;
    const normalizedRoomId = normalizeRoomId(roomId);
    if (suppressSyncRef.current) {
      suppressSyncRef.current = false;
      return;
    }
    console.log('[pdf-debug][ui] emitting pdf-change', {
      roomId,
      normalizedRoomId,
      page,
      mode,
      socketId: socket.id,
    });
    socket.emit('pdf-change', { roomId: normalizedRoomId, page });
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
        setError('');
        console.log('[pdf-debug][ui] loading pdf document', { roomId, pdfUrl });
        task = getDocument(pdfUrl);
        const doc = await task.promise;
        if (cancelled) {
          doc.destroy();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages || 0);
        console.log('[pdf-debug][ui] pdf loaded', {
          roomId,
          pdfUrl,
          numPages: doc.numPages,
        });
        setPage((current) => Math.min(Math.max(current, 1), Math.max(1, doc.numPages || 1)));
      } catch (loadError) {
        if (!cancelled) {
          console.error('[pdf-debug][ui] pdf load failed', {
            roomId,
            pdfUrl,
            message: loadError?.message,
          });
          setError('Failed to load PDF.');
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
      const context = canvas.getContext('2d');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await pdfPage.render({ canvasContext: context, viewport }).promise;
      console.log('[pdf-debug][ui] rendered page', {
        roomId,
        page: safePage,
        numPages,
        width: viewport.width,
        height: viewport.height,
      });
      if (cancelled) return;
    }

    renderPage().catch(() => {
      if (!cancelled) setError('Failed to render page.');
    });

    return () => {
      cancelled = true;
    };
  }, [numPages, page]);

  const canGoPrev = page > 1;
  const canGoNext = numPages > 0 && page < numPages;

  return (
    <div style={overlayStyle} onClick={(event) => event.target === event.currentTarget && onClose?.()}>
      <div style={panelStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 22, color: '#f8fafc' }}>Study PDF</h3>
            <div style={{ marginTop: 4, fontSize: 12, color: '#94a3b8' }}>
              Upload once, then choose private view or synchronized shared mode.
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              border: '1px solid rgba(148,163,184,0.35)',
              background: 'rgba(15,23,42,0.5)',
              color: '#cbd5e1',
              borderRadius: 10,
              padding: '8px 12px',
              cursor: 'pointer',
            }}>
            Close
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
          <label
            style={{
              borderRadius: 10,
              border: '1px solid rgba(56,189,248,0.45)',
              background: 'rgba(14,116,144,0.2)',
              color: '#67e8f9',
              padding: '8px 12px',
              fontSize: 13,
              cursor: uploading ? 'not-allowed' : 'pointer',
              opacity: uploading ? 0.7 : 1,
            }}>
            {uploading ? 'Uploading…' : 'Upload PDF'}
            <input type="file" accept="application/pdf,.pdf" onChange={onFilePicked} disabled={uploading} hidden />
          </label>

          {pendingUrl && (
            <>
              <button
                onClick={openPrivately}
                style={{
                  borderRadius: 10,
                  border: '1px solid rgba(96,165,250,0.45)',
                  background: 'rgba(37,99,235,0.2)',
                  color: '#bfdbfe',
                  padding: '8px 12px',
                  fontSize: 13,
                  cursor: 'pointer',
                }}>
                Open for me only
              </button>
              <button
                onClick={shareWithPartner}
                style={{
                  borderRadius: 10,
                  border: '1px solid rgba(52,211,153,0.45)',
                  background: 'rgba(5,150,105,0.2)',
                  color: '#a7f3d0',
                  padding: '8px 12px',
                  fontSize: 13,
                  cursor: 'pointer',
                }}>
                Share with partner
              </button>
            </>
          )}

          {mode && (
            <span style={{ fontSize: 12, color: '#cbd5e1' }}>
              Mode: {mode === 'private' ? 'Private' : 'Shared'}
            </span>
          )}
        </div>

        {error && (
          <div
            style={{
              marginBottom: 10,
              border: '1px solid rgba(248,113,113,0.5)',
              background: 'rgba(127,29,29,0.35)',
              color: '#fecaca',
              borderRadius: 10,
              padding: '8px 10px',
              fontSize: 13,
            }}>
            {error}
          </div>
        )}

        {pdfUrl && (
          <>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
              <button
                disabled={!canGoPrev}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                style={{
                  borderRadius: 8,
                  border: '1px solid rgba(148,163,184,0.35)',
                  background: canGoPrev ? 'rgba(15,23,42,0.45)' : 'rgba(15,23,42,0.2)',
                  color: '#e2e8f0',
                  padding: '7px 10px',
                  cursor: canGoPrev ? 'pointer' : 'not-allowed',
                }}>
                Previous
              </button>
              <button
                disabled={!canGoNext}
                onClick={() => setPage((value) => Math.min(numPages, value + 1))}
                style={{
                  borderRadius: 8,
                  border: '1px solid rgba(148,163,184,0.35)',
                  background: canGoNext ? 'rgba(15,23,42,0.45)' : 'rgba(15,23,42,0.2)',
                  color: '#e2e8f0',
                  padding: '7px 10px',
                  cursor: canGoNext ? 'pointer' : 'not-allowed',
                }}>
                Next
              </button>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>
                Page {Math.min(page, Math.max(numPages, 1))} / {Math.max(numPages, 1)}
              </span>
              {loading && <span style={{ fontSize: 12, color: '#67e8f9' }}>Loading…</span>}
            </div>

            <div
              style={{
                width: '100%',
                overflow: 'auto',
                maxHeight: '62vh',
                borderRadius: 14,
                border: '1px solid rgba(148,163,184,0.2)',
                background: 'rgba(2,6,23,0.75)',
                padding: 12,
              }}>
              <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', display: 'block' }} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}