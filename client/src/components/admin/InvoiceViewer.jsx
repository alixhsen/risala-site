import { useEffect, useRef, useState } from 'react';
import { X, Download, ZoomIn, ZoomOut, RotateCw, Maximize2, ExternalLink, FileText } from 'lucide-react';
import { isPdf } from './InvoiceInput.jsx';

const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3, 4];

// File name for the download: "فاتورة-2026-12-17-وقود.pdf"; characters that
// aren't allowed in file names are dropped.
export function invoiceFileName(url, parts = []) {
  const ext = (String(url).match(/\.[a-z0-9]+$/i) || ['.jpg'])[0].toLowerCase();
  const base = ['فاتورة', ...parts].filter(Boolean).join('-').replace(/[\\/:*?"<>|\s]+/g, '-');
  return `${base}${ext}`;
}

// Full-screen viewer for an attached invoice: photos can be zoomed, rotated
// and dragged; PDFs show in the browser's PDF reader. Both can be downloaded.
export default function InvoiceViewer({ url, title = 'الفاتورة', fileName, onClose }) {
  const pdf = isPdf(url);
  const [zoom, setZoom] = useState(1);
  const [rotate, setRotate] = useState(0);
  const [failed, setFailed] = useState(false);
  const closeRef = useRef(null);
  const boxRef = useRef(null);
  const stageRef = useRef(null);
  const drag = useRef(null);
  const name = fileName || invoiceFileName(url);

  const zoomBy = (dir) => setZoom((z) => {
    const i = ZOOMS.findIndex((v) => v >= z - 0.001);
    return ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, (i < 0 ? ZOOMS.length - 1 : i) + dir))];
  });

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (!pdf && (e.key === '+' || e.key === '=')) zoomBy(1);
      if (!pdf && e.key === '-') zoomBy(-1);
      if (!pdf && (e.key === 'r' || e.key === 'R')) setRotate((r) => (r + 90) % 360);
      if (e.key === 'Tab') {
        const items = [...(boxRef.current?.querySelectorAll('button, a[href], iframe') || [])];
        if (!items.length) return;
        const i = items.indexOf(document.activeElement);
        e.preventDefault();
        items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      if (opener && opener.isConnected) opener.focus?.();
    };
  }, [onClose, pdf]);

  // Drag to move around a zoomed photo.
  const onPointerDown = (e) => {
    const el = stageRef.current;
    if (!el || zoom <= 1) return;
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current; const el = stageRef.current;
    if (!d || !el) return;
    el.scrollLeft = d.left - (e.clientX - d.x);
    el.scrollTop = d.top - (e.clientY - d.y);
  };
  const onPointerUp = () => { drag.current = null; };

  const sideways = rotate % 180 !== 0;

  return (
    <div className="inv-viewer" role="dialog" aria-modal="true" aria-label={title} ref={boxRef}>
      <div className="inv-viewer-bar">
        <div className="inv-viewer-title">
          {pdf && <FileText size={18} aria-hidden="true" />}
          <strong>{title}</strong>
        </div>
        <div className="inv-viewer-tools">
          {!pdf && !failed && (
            <>
              <button type="button" className="inv-tool" onClick={() => zoomBy(-1)} disabled={zoom <= ZOOMS[0]} aria-label="تصغير" title="تصغير (-)"><ZoomOut size={18} aria-hidden="true" /></button>
              <span className="inv-zoom" aria-live="polite">{Math.round(zoom * 100)}%</span>
              <button type="button" className="inv-tool" onClick={() => zoomBy(1)} disabled={zoom >= ZOOMS[ZOOMS.length - 1]} aria-label="تكبير" title="تكبير (+)"><ZoomIn size={18} aria-hidden="true" /></button>
              <button type="button" className="inv-tool" onClick={() => { setZoom(1); setRotate(0); }} aria-label="ملاءمة الشاشة" title="ملاءمة الشاشة"><Maximize2 size={18} aria-hidden="true" /></button>
              <button type="button" className="inv-tool" onClick={() => setRotate((r) => (r + 90) % 360)} aria-label="تدوير" title="تدوير (R)"><RotateCw size={18} aria-hidden="true" /></button>
              <span className="inv-sep" aria-hidden="true" />
            </>
          )}
          <a className="inv-tool inv-download" href={url} download={name} title={`تنزيل ${name}`}>
            <Download size={18} aria-hidden="true" /> <span>تنزيل</span>
          </a>
          <a className="inv-tool" href={url} target="_blank" rel="noreferrer" aria-label="فتح في نافذة جديدة" title="فتح في نافذة جديدة"><ExternalLink size={18} aria-hidden="true" /></a>
          <button ref={closeRef} type="button" className="inv-tool" onClick={onClose} aria-label="إغلاق" title="إغلاق (Esc)"><X size={20} aria-hidden="true" /></button>
        </div>
      </div>

      {pdf ? (
        <iframe className="inv-viewer-pdf" src={url} title={title} />
      ) : (
        <div
          ref={stageRef}
          className={`inv-viewer-stage${zoom > 1 ? ' is-zoomed' : ''}`}
          onClick={(e) => { if (e.target === e.currentTarget && zoom <= 1) onClose(); }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {failed ? (
            <p className="inv-viewer-error">تعذّر عرض الصورة. جرّب تنزيلها.</p>
          ) : (
            <img
              src={url}
              alt={title}
              draggable={false}
              onError={() => setFailed(true)}
              onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
              style={{
                transform: `rotate(${rotate}deg)`,
                maxWidth: zoom === 1 ? (sideways ? '85vh' : '100%') : 'none',
                maxHeight: zoom === 1 ? (sideways ? '100vw' : '100%') : 'none',
                width: zoom === 1 ? undefined : `${zoom * 100}%`,
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
