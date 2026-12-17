import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, ImageOff, RotateCcw } from 'lucide-react';
import { drawSocial, loadImage, instagramHandle } from '../lib/cover.js';
import { designByKey, savedDesign, saveDesign, loadDesignFonts } from '../lib/designs.js';
import DesignPicker from './DesignPicker.jsx';

const W = 1080;
const H = 1350;
const fileName = (base, suffix) => `${(base || 'منشور').replace(/[\\/:*?"<>|]/g, '').trim() || 'منشور'}-${suffix}.jpg`;

// Draws onto a fresh canvas and saves it as a JPEG.
function saveImage(draw, name) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  draw(canvas.getContext('2d'));
  return new Promise((resolve) => canvas.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    resolve();
  }, 'image/jpeg', 0.92));
}

// A single generated image: a canvas preview plus its own download button.
// Dragging the preview slides the shared photo crop (both cards use the
// same cover photo, so they stay in sync).
function SocialCard({ draw, label, text, fileSuffix, fileBase, draggable = true, onPointerDown, onPointerMove, onPointerUp }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !draw) return;
    canvas.width = W;
    canvas.height = H;
    draw(canvas.getContext('2d'));
  }, [draw]);

  const download = () => saveImage(draw, fileName(fileBase, fileSuffix));

  return (
    <figure className="social-card">
      <div className="social-card-canvas">
        <canvas
          ref={canvasRef}
          className={draggable ? 'draggable' : ''}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      </div>
      <figcaption>
        <strong>{label}</strong>
        <span>{text}</span>
        <button type="button" className="btn outline" onClick={download}>
          <Download size={15} aria-hidden="true" /> تنزيل الصورة
        </button>
      </figcaption>
    </figure>
  );
}

// Two ready-to-post Instagram/Facebook images, generated automatically from
// the post's own fields as they're filled in - no separate design step.
// The first pairs the cover photo with the title, date and short summary;
// the second carries the same design with the date, the response team and
// the full details, so posting both together reads as one consistent set.
// Both share one zoom/position for the photo - drag either preview, or use
// the zoom slider, and both stay in sync since it's the same source photo.
export default function SocialPost({ settings, title, coverUrl, dateLabel, typeLabel, typeColor, summary, body, names }) {
  const drag = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [logo, setLogo] = useState(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [crop, setCrop] = useState({ zoom: 1, posX: 0, posY: 0 });
  const [designKey, setDesignKey] = useState(savedDesign);
  const design = designByKey(designKey);
  const pickDesign = (key) => { saveDesign(key); setDesignKey(key); };

  useEffect(() => {
    let alive = true;
    Promise.all([...['400', '700', '900'].map((w) => document.fonts.load(`${w} 40px "Cairo"`, 'نشاط')), loadDesignFonts()])
      .catch(() => {})
      .then(() => alive && setFontsReady(true));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    if (settings.logo_url) loadImage(settings.logo_url).then((img) => alive && setLogo(img)).catch(() => {});
    return () => { alive = false; };
  }, [settings.logo_url]);

  useEffect(() => {
    let alive = true;
    setPhotoFailed(false);
    setCrop({ zoom: 1, posX: 0, posY: 0 });
    if (!coverUrl) { setPhoto(null); return undefined; }
    loadImage(coverUrl)
      .then((img) => alive && setPhoto(img))
      .catch(() => alive && setPhotoFailed(true));
    return () => { alive = false; };
  }, [coverUrl]);

  // Drag on either preview to slide the shared photo crop.
  const onPointerDown = (e) => {
    if (!photo) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, posX: crop.posX, posY: crop.posY };
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    setCrop((c) => ({
      ...c,
      posX: clamp(drag.current.posX - ((e.clientX - drag.current.x) / rect.width) * 2.4),
      posY: clamp(drag.current.posY - ((e.clientY - drag.current.y) / rect.height) * 2.4),
    }));
  };
  const onPointerUp = () => { drag.current = null; };

  // Redraw only when something the images show has changed - not on every
  // keystroke elsewhere in the editor.
  const namesKey = (names || []).filter(Boolean).join('|');
  const [drawFirst, drawSecond] = useMemo(() => {
    const base = {
      photo, logo, zoom: crop.zoom, posX: crop.posX, posY: crop.posY, color: 'green',
      line1: settings.line1, line3: settings.line3,
      phone: settings.phone, instagramHandle: instagramHandle(settings.instagram),
      dateLabel, typeColor,
    };
    const people = namesKey ? namesKey.split('|') : [];
    if (design) {
      return [
        (ctx) => design.cover(ctx, W, H, { ...base, title, typeLabel, summary }),
        (ctx) => design.card(ctx, W, H, { ...base, title, typeLabel, names: people, body }),
      ];
    }
    return [
      (ctx) => drawSocial(ctx, W, H, { ...base, title, typeLabel, body: summary }),
      (ctx) => drawSocial(ctx, W, H, { ...base, body, names: people }),
    ];
  }, [design, photo, logo, crop, settings, dateLabel, typeColor, title, typeLabel, summary, body, namesKey]);

  const [savingBoth, setSavingBoth] = useState(false);
  async function downloadBoth() {
    setSavingBoth(true);
    await saveImage(drawFirst, fileName(title, 'غلاف'));
    // A short pause so the browser doesn't drop the second download.
    await new Promise((r) => setTimeout(r, 400));
    await saveImage(drawSecond, fileName(title, 'تفاصيل'));
    setSavingBoth(false);
  }

  const picker = (
    <div className="social-design">
      <p>نمط التصميم</p>
      <DesignPicker value={designKey} onChange={pickDesign} />
    </div>
  );

  if (photoFailed) return <p className="error">تعذّر تحميل صورة الغلاف.</p>;
  if (!fontsReady || (coverUrl && !photo)) return <p className="muted">جارٍ تجهيز الصور…</p>;

  // No cover yet: the classic look needs one, but a designed style can still
  // make the details image.
  if (!coverUrl) {
    return (
      <div className="social-generated">
        {picker}
        <p className="hint"><ImageOff size={15} aria-hidden="true" /> {design
          ? 'ارفع صورة الغلاف لتُنشأ الصورة الأولى أيضاً. صورة التفاصيل جاهزة أدناه.'
          : 'ارفع صورة الغلاف أولاً، لتُنشأ صورتا التواصل الاجتماعي تلقائياً، أو اختر نمطاً آخر لإنشاء صورة التفاصيل الآن.'}</p>
        {design && (
          <div className="social-pair">
            <SocialCard
              label="صورة التفاصيل"
              text="التاريخ، الفريق والتفاصيل الكاملة"
              fileSuffix="تفاصيل"
              fileBase={title}
              draw={drawSecond}
              draggable={false}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="social-generated">
      {picker}
      <div className="social-zoom">
        <span>تكبير الصورة</span>
        <input
          type="range" min="1" max="3" step="0.01" value={crop.zoom}
          aria-label="تكبير الصورة"
          onChange={(e) => setCrop((c) => ({ ...c, zoom: Number(e.target.value) }))}
        />
        <strong>{Math.round(crop.zoom * 100)}%</strong>
        <button type="button" className="btn gen-reset" onClick={() => setCrop({ zoom: 1, posX: 0, posY: 0 })}>
          <RotateCcw size={14} aria-hidden="true" /> إعادة الضبط
        </button>
      </div>
      <p className="social-zoom-hint">اسحب أي صورة لتحريكها، أو كبّرها من المنزلق - التغيير ينعكس على الصورتين معاً.</p>

      <div className="social-pair">
        <SocialCard
          label="الصورة الأولى"
          text="الغلاف مع العنوان والتاريخ والملخّص"
          fileSuffix="غلاف"
          fileBase={title}
          draw={drawFirst}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        />
        <SocialCard
          label="الصورة الثانية"
          text="نفس التصميم - التاريخ، الفريق والتفاصيل الكاملة"
          fileSuffix="تفاصيل"
          fileBase={title}
          draw={drawSecond}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        />
      </div>
      <button type="button" className="btn primary social-both" disabled={savingBoth} onClick={downloadBoth}>
        <Download size={16} aria-hidden="true" /> {savingBoth ? 'جارٍ التنزيل…' : 'تنزيل الصورتين معاً'}
      </button>
    </div>
  );
}
