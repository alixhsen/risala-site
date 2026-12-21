import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, ImageOff, RotateCcw, MoveVertical, Hash } from 'lucide-react';
import { drawSocial, loadImage, instagramHandle } from '../lib/cover.js';
import { designByKey, savedDesign, saveDesign, loadDesignFonts, drawSlide, drawPageNumber } from '../lib/designs.js';
import DesignPicker from './DesignPicker.jsx';

const W = 1080;
const H = 1350;
const NO_CROP = { zoom: 1, posX: 0, posY: 0 };
// Photo height on the details image, as a share of the image height.
const DETAIL_PHOTO = { classic: 0.45, editorial: 0.3, minimal: 0.3, night: 0.3, heritage: 0.3 };
// The post text split into paragraphs, for designs with one quote per slide.
const paragraphs = (text) => String(text || '').split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean).slice(0, 8);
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

// One generated image: the preview (drag it to move the photo), its own zoom,
// any extra controls, and a download button. Each image keeps its own crop.
function SocialCard({ draw, label, text, file, crop, onCrop, children }) {
  const canvasRef = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !draw) return;
    canvas.width = W;
    canvas.height = H;
    draw(canvas.getContext('2d'));
  }, [draw]);

  const clamp = (v) => Math.max(-1, Math.min(1, v));
  const down = (e) => {
    if (!onCrop) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, posX: crop.posX, posY: crop.posY };
  };
  const move = (e) => {
    if (!drag.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    onCrop({
      ...crop,
      posX: clamp(drag.current.posX - ((e.clientX - drag.current.x) / rect.width) * 2.4),
      posY: clamp(drag.current.posY - ((e.clientY - drag.current.y) / rect.height) * 2.4),
    });
  };
  const up = () => { drag.current = null; };

  return (
    <figure className="social-card">
      <div className="social-card-canvas">
        <canvas
          ref={canvasRef}
          className={onCrop ? 'draggable' : ''}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      </div>
      <figcaption>
        <strong>{label}</strong>
        <span>{text}</span>
        {onCrop && (
          <div className="social-ctl">
            <span>تكبير</span>
            <input type="range" min="1" max="3" step="0.01" value={crop.zoom} aria-label={`تكبير ${label}`} onChange={(e) => onCrop({ ...crop, zoom: Number(e.target.value) })} />
            <button type="button" className="icon-btn" onClick={() => onCrop(NO_CROP)} title="إعادة الضبط" aria-label={`إعادة ضبط ${label}`}><RotateCcw size={14} aria-hidden="true" /></button>
          </div>
        )}
        {children}
        <button type="button" className="btn outline" onClick={() => saveImage(draw, file)}>
          <Download size={15} aria-hidden="true" /> تنزيل الصورة
        </button>
      </figcaption>
    </figure>
  );
}

// Ready-to-post Instagram/Facebook images, made from the post's own fields:
// the cover, the details image (date, team and full text) and one designed
// slide per extra photo, all in the chosen style and numbered as one set.
// Every image keeps its own photo position and zoom.
export default function SocialPost({ settings, title, coverUrl, dateLabel, typeLabel, typeColor, summary, body, team, kicker, photos = [] }) {
  const [cover, setCover] = useState(null);
  const [coverFailed, setCoverFailed] = useState(false);
  const [extra, setExtra] = useState({}); // url -> image
  const [logo, setLogo] = useState(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [crops, setCrops] = useState({});
  const [detailH, setDetailH] = useState(null);
  const [numbered, setNumbered] = useState(true);
  const [withQuotes, setWithQuotes] = useState(true);
  const [designKey, setDesignKey] = useState(savedDesign);
  const design = designByKey(designKey);
  const pickDesign = (key) => { saveDesign(key); setDesignKey(key); setDetailH(null); };
  const cropOf = (k) => crops[k] || NO_CROP;
  const setCrop = (k) => (c) => setCrops((all) => ({ ...all, [k]: c }));
  const photoH = detailH ?? DETAIL_PHOTO[designKey] ?? 0.3;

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
    setCoverFailed(false);
    setCrops((all) => ({ ...all, cover: NO_CROP, details: NO_CROP }));
    if (!coverUrl) { setCover(null); return undefined; }
    loadImage(coverUrl)
      .then((img) => alive && setCover(img))
      .catch(() => alive && setCoverFailed(true));
    return () => { alive = false; };
  }, [coverUrl]);

  // Extra photos load in the background; a photo that fails is skipped.
  const photosKey = photos.join('|');
  useEffect(() => {
    let alive = true;
    for (const url of photos) {
      if (extra[url] !== undefined) continue;
      loadImage(url)
        .then((img) => alive && setExtra((m) => ({ ...m, [url]: img })))
        .catch(() => alive && setExtra((m) => ({ ...m, [url]: false })));
    }
    return () => { alive = false; };
  }, [photosKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const slides = photos.filter((u) => extra[u]);
  // The statement style draws its own background, so it needs no cover photo.
  const ownBackground = designKey === 'statement';
  const hasCover = !!(coverUrl && cover) || ownBackground;
  // The classic look needs the cover photo for its details image too.
  const hasDetails = hasCover || !!design;
  const quotes = design?.quotes && withQuotes ? paragraphs(body) : [];
  const total = (hasCover ? 1 : 0) + (hasDetails ? 1 : 0) + quotes.length + slides.length;
  const own = !!design?.ownNumbers;
  const showNumbers = numbered && total > 1 && !design?.noNumbers;

  const base = useMemo(() => ({
    logo, color: 'green',
    line1: settings.line1, line3: settings.line3,
    phone: settings.phone, instagramHandle: instagramHandle(settings.instagram),
    dateLabel, typeColor, team, kicker,
    // The statement style puts the post's photo behind every image.
    bg: designKey === 'statement' ? cover : undefined,
  }), [logo, settings, dateLabel, typeColor, team, kicker, designKey, cover]);

  const coverCrop = cropOf('cover');
  const detailCrop = cropOf('details');
  const drawCoverImg = useMemo(() => {
    const n = 1;
    const o = { ...base, photo: cover, ...coverCrop, title, typeLabel, summary, n, total: showNumbers ? total : 0 };
    return (ctx) => {
      if (design) design.cover(ctx, W, H, o); else drawSocial(ctx, W, H, { ...o, body: summary });
      if (showNumbers && !own) drawPageNumber(ctx, W, H, n, total, designKey);
    };
  }, [base, cover, coverCrop, title, typeLabel, summary, design, designKey, showNumbers, total, own]);

  const drawDetailsImg = useMemo(() => {
    const n = hasCover ? 2 : 1;
    const o = { ...base, photo: cover, ...detailCrop, photoH: cover ? photoH : undefined, title, typeLabel, team, body, n, total: showNumbers ? total : 0 };
    return (ctx) => {
      if (design) design.card(ctx, W, H, o); else drawSocial(ctx, W, H, { ...o, title: '', typeLabel: '' });
      if (showNumbers && !own) drawPageNumber(ctx, W, H, n, total, designKey);
    };
  }, [base, cover, detailCrop, photoH, title, typeLabel, team, body, design, designKey, hasCover, showNumbers, total, own]);

  // One slide per paragraph, for designs that quote the text (numbered 1, 2…).
  const quoteDraws = useMemo(() => quotes.map((quote, i) => {
    const n = (hasCover ? 1 : 0) + (hasDetails ? 1 : 0) + i + 1;
    const o = { ...base, title, typeLabel, quote, caption: 'مركز الإمام علي الهادي(ع) التطوعي - بئر حسن', n, total: showNumbers ? total : 0 };
    return (ctx) => design.slide(ctx, W, H, o);
  }), [quotes.join('|'), base, title, typeLabel, dateLabel, design, hasCover, hasDetails, showNumbers, total]); // eslint-disable-line react-hooks/exhaustive-deps

  const slideDraws = useMemo(() => slides.map((url, i) => {
    const n = (hasCover ? 1 : 0) + (hasDetails ? 1 : 0) + quotes.length + i + 1;
    const o = { ...base, photo: extra[url], ...(crops[url] || NO_CROP), title, typeLabel, n, total: showNumbers ? total : 0 };
    return (ctx) => {
      if (design?.slide) design.slide(ctx, W, H, o); else drawSlide(ctx, W, H, o, designKey);
      if (showNumbers && !own) drawPageNumber(ctx, W, H, n, total, designKey);
    };
  }), [slides.join('|'), extra, crops, base, title, typeLabel, design, designKey, hasCover, hasDetails, quotes.length, showNumbers, total, own]); // eslint-disable-line react-hooks/exhaustive-deps

  const [savingAll, setSavingAll] = useState(false);
  async function downloadAll() {
    setSavingAll(true);
    const list = [
      ...(hasCover ? [[drawCoverImg, 'غلاف']] : []),
      ...(hasDetails ? [[drawDetailsImg, 'تفاصيل']] : []),
      ...quoteDraws.map((d, i) => [d, `نص-${i + 1}`]),
      ...slideDraws.map((d, i) => [d, `صورة-${i + 1}`]),
    ];
    for (let i = 0; i < list.length; i++) {
      const [draw, name] = list[i];
      await saveImage(draw, fileName(title, `${String(i + 1).padStart(2, '0')}-${name}`));
      // A short pause so the browser doesn't drop the next download.
      if (i < list.length - 1) await new Promise((r) => setTimeout(r, 400));
    }
    setSavingAll(false);
  }

  if (coverFailed) return <p className="error">تعذّر تحميل صورة الغلاف.</p>;
  if (!fontsReady || (coverUrl && !cover && !ownBackground)) return <p className="muted">جارٍ تجهيز الصور…</p>;

  const waiting = photos.filter((u) => extra[u] === undefined).length;
  const failed = photos.filter((u) => extra[u] === false).length;

  return (
    <div className="social-generated">
      <div className="social-design">
        <p>نمط التصميم</p>
        <DesignPicker value={designKey} onChange={pickDesign} />
      </div>

      <div className="social-options">
        {!design?.noNumbers && <label className="social-check">
          <input type="checkbox" checked={numbered} onChange={(e) => setNumbered(e.target.checked)} />
          <Hash size={15} aria-hidden="true" /> ترقيم الصور ({total})
        </label>}
        {design?.quotes && (
          <label className="social-check">
            <input type="checkbox" checked={withQuotes} onChange={(e) => setWithQuotes(e.target.checked)} />
            شريحة لكل فقرة من النص ({paragraphs(body).length})
          </label>
        )}
        {!team && <span className="social-note">لم يُحدَّد الفريق، فلن يظهر اسمه على الصور. اختره من «المعلومات الأساسية».</span>}
      </div>

      {!coverUrl && !ownBackground && (
        <p className="hint"><ImageOff size={15} aria-hidden="true" /> {design
          ? 'ارفع صورة الغلاف لتُنشأ صورة الغلاف أيضاً.'
          : 'ارفع صورة الغلاف أولاً، أو اختر نمطاً آخر لإنشاء صورة التفاصيل الآن.'}</p>
      )}
      <p className="social-zoom-hint">اسحب أي صورة لتحريكها، وكبّرها من منزلقها. كل صورة تتحرّك وحدها.</p>

      <div className="social-pair">
        {hasCover && (
          <SocialCard
            label="الغلاف"
            text="الصورة مع العنوان والتاريخ والملخّص"
            file={fileName(title, 'غلاف')}
            draw={drawCoverImg}
            crop={coverCrop}
            onCrop={cover ? setCrop('cover') : null}
          />
        )}
        {hasDetails && (
          <SocialCard
            label="التفاصيل"
            text="التاريخ والفريق والتفاصيل الكاملة"
            file={fileName(title, 'تفاصيل')}
            draw={drawDetailsImg}
            crop={detailCrop}
            onCrop={cover && !ownBackground ? setCrop('details') : null}
          >
            {cover && !ownBackground && (
              <div className="social-ctl">
                <MoveVertical size={15} aria-hidden="true" />
                <span>ارتفاع الصورة</span>
                <input type="range" min="0.2" max="0.6" step="0.01" value={photoH} aria-label="ارتفاع الصورة في صورة التفاصيل" onChange={(e) => setDetailH(Number(e.target.value))} />
                <strong>{Math.round(photoH * 100)}%</strong>
              </div>
            )}
          </SocialCard>
        )}
        {quoteDraws.map((draw, i) => (
          <SocialCard
            key={`q${i}`}
            label={`الفقرة ${i + 1}`}
            text="من نص المنشور"
            file={fileName(title, `نص-${i + 1}`)}
            draw={draw}
          />
        ))}
        {slides.map((url, i) => (
          <SocialCard
            key={url}
            label={`صورة ${i + 1}`}
            text="من الصور الإضافية للمنشور"
            file={fileName(title, `صورة-${i + 1}`)}
            draw={slideDraws[i]}
            crop={crops[url] || NO_CROP}
            onCrop={setCrop(url)}
          />
        ))}
      </div>
      {waiting > 0 && <p className="muted">جارٍ تجهيز {waiting} من الصور الإضافية…</p>}
      {failed > 0 && <p className="error">تعذّر تحميل {failed} من الصور الإضافية.</p>}
      {total > 1 && (
        <button type="button" className="btn primary social-both" disabled={savingAll} onClick={downloadAll}>
          <Download size={16} aria-hidden="true" /> {savingAll ? 'جارٍ التنزيل…' : `تنزيل كل الصور (${total})`}
        </button>
      )}
    </div>
  );
}
