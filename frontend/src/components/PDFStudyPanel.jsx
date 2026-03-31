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
  zIndex: 1203,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'rgba(0,0,0,0.84)',
  backdropFilter: 'blur(8px)',
};

const panelStyle = {
  width: '92%',
  maxWidth: 980,
  maxHeight: 'calc(100vh - 132px)',
  overflow: 'auto',
  border: '4px solid #000',
  background: '#fff',
  boxShadow: '8px 8px 0 rgba(0,0,0,1)',
  padding: 14,
  color: '#000',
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

export default function PDFStudyPanel({ socket, roomId, initialSharedPdf, onClose, isFullscreen = false }) {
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
    <div 
      style={{ ...overlayStyle, top: isFullscreen ? 0 : 48 }} 
      onClick={(event) => event.target === event.currentTarget && onClose?.()}
      onTouchStart={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div style={panelStyle} className="font-pixel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, borderBottom: '4px solid #000', paddingBottom: 8 }}>
          <div>
            <h3 className="font-pixel" style={{ margin: 0, fontSize: 14, color: '#000', textTransform: 'uppercase' }}>Study PDF</h3>
            <div className="font-pixel" style={{ marginTop: 6, fontSize: 9, color: 'rgba(0,0,0,0.6)' }}>
              Upload once, then choose private view or synchronized shared mode.
            </div>
          </div>
          <button
            className="font-pixel"
            onClick={onClose}
            style={{
              border: '3px solid #000',
              background: 'red',
              color: '#000',
              fontSize: 10,
              padding: '8px 10px',
              boxShadow: '2px 2px 0 rgba(0,0,0,1)',
              cursor: 'pointer',
            }}>
            Close
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
          <button
            className="font-pixel"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById('pdf-upload-input')?.click();
            }}
            onTouchEnd={(e) => {
              e.preventDefault();
              document.getElementById('pdf-upload-input')?.click();
            }}
            style={{
              border: '3px solid #000',
              background: '#4CA8FF',
              color: '#fff',
              textTransform: 'uppercase',
              padding: '8px 10px',
              fontSize: 10,
              boxShadow: '2px 2px 0 rgba(0,0,0,1)',
              cursor: uploading ? 'not-allowed' : 'pointer',
              opacity: uploading ? 0.7 : 1,
            }}>
            {uploading ? 'Uploading…' : 'Upload PDF'}
          </button>
          <input 
            id="pdf-upload-input"
            type="file" 
            accept="application/pdf,.pdf" 
            onChange={onFilePicked} 
            disabled={uploading} 
            style={{ display: 'none' }} 
          />

          {pendingUrl && (
            <>
              <button
                className="font-pixel"
                onClick={openPrivately}
                style={{
                  border: '3px solid #000',
                  background: '#FFD12B',
                  color: '#000',
                  textTransform: 'uppercase',
                  padding: '8px 10px',
                  fontSize: 10,
                  boxShadow: '2px 2px 0 rgba(0,0,0,1)',
                  cursor: 'pointer',
                }}>
                Open for me only
              </button>
              <button
                className="font-pixel"
                onClick={shareWithPartner}
                style={{
                  border: '3px solid #000',
                  background: '#3B82F6',
                  color: '#fff',
                  textTransform: 'uppercase',
                  padding: '8px 10px',
                  fontSize: 10,
                  boxShadow: '2px 2px 0 rgba(0,0,0,1)',
                  cursor: 'pointer',
                }}>
                Share with partner
              </button>
            </>
          )}

          {mode && (
            <span className="font-pixel" style={{ fontSize: 10, color: 'rgba(0,0,0,0.75)' }}>
              Mode: {mode === 'private' ? 'Private' : 'Shared'}
            </span>
          )}
        </div>

        {error && (
          <div
            style={{
              marginBottom: 10,
              border: '3px solid #000',
              background: '#FCA5A5',
              color: '#7f1d1d',
              padding: '8px 10px',
              fontSize: 11,
              fontFamily: 'Space Grotesk, sans-serif',
            }}>
            {error}
          </div>
        )}

        {pdfUrl && (
          <>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
              <button
                className="font-pixel"
                disabled={!canGoPrev}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                style={{
                  border: '3px solid #000',
                  background: canGoPrev ? '#ffffff' : '#f3f4f6',
                  color: canGoPrev ? '#000' : 'rgba(0,0,0,0.35)',
                  fontSize: 10,
                  padding: '7px 9px',
                  boxShadow: canGoPrev ? '2px 2px 0 rgba(0,0,0,1)' : 'none',
                  cursor: canGoPrev ? 'pointer' : 'not-allowed',
                }}>
                Previous
              </button>
              <button
                className="font-pixel"
                disabled={!canGoNext}
                onClick={() => setPage((value) => Math.min(numPages, value + 1))}
                style={{
                  border: '3px solid #000',
                  background: canGoNext ? '#ffffff' : '#f3f4f6',
                  color: canGoNext ? '#000' : 'rgba(0,0,0,0.35)',
                  fontSize: 10,
                  padding: '7px 9px',
                  boxShadow: canGoNext ? '2px 2px 0 rgba(0,0,0,1)' : 'none',
                  cursor: canGoNext ? 'pointer' : 'not-allowed',
                }}>
                Next
              </button>
              <span className="font-pixel" style={{ fontSize: 10, color: 'rgba(0,0,0,0.7)' }}>
                Page {Math.min(page, Math.max(numPages, 1))} / {Math.max(numPages, 1)}
              </span>
              {loading && <span className="font-pixel" style={{ fontSize: 10, color: '#3B82F6' }}>Loading…</span>}
            </div>

            <div
              style={{
                width: '100%',
                overflow: 'auto',
                maxHeight: '62vh',
                border: '4px solid #000',
                background: '#f8fafc',
                padding: 10,
              }}>
              <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', display: 'block' }} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
