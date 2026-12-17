// The admin session is an httpOnly cookie set by the server, so page scripts
// never see the token. Every request carries X-Requested-With, which the server
// requires for changes (a cross-site form cannot set it).
const CSRF_HEADER = { 'X-Requested-With': 'risala-admin' };

// api('/admin/posts', { method: 'POST', body: {...} })  -> JSON
// api('/admin/upload', { method: 'POST', form: formData }) -> file upload
export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = { ...CSRF_HEADER };
  if (body) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: form || (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new Error('تعذر الاتصال بالخادم');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path.startsWith('/admin')) {
    window.location.assign('/admin/login');
  }
  if (!res.ok) throw new Error(data.error || 'حدث خطأ');
  return data;
}

// Ends the session on the server and clears the token kept by older versions of the admin.
export async function logout() {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  try { localStorage.removeItem('risala_token'); } catch { /* storage unavailable */ }
}

export async function uploadImage(fileOrBlob, filename = 'image.jpg') {
  const form = new FormData();
  form.append('image', fileOrBlob, fileOrBlob.name || filename);
  const { url } = await api('/admin/upload', { method: 'POST', form });
  return url;
}

// Uploads an invoice/receipt (PDF or image) and returns its URL.
export async function uploadDocument(file) {
  const form = new FormData();
  form.append('file', file, file.name);
  const { url } = await api('/admin/upload-document', { method: 'POST', form });
  return url;
}

// Routes an image or video file to the right upload endpoint and returns
// { url, kind } ready to store on a post's media list.
export async function uploadMedia(file) {
  const isVideo = file.type.startsWith('video/');
  const form = new FormData();
  form.append(isVideo ? 'video' : 'image', file, file.name);
  return api(isVideo ? '/admin/upload-video' : '/admin/upload', { method: 'POST', form });
}

export const CATEGORIES = {
  mission: 'مهمة',
  activity: 'نشاط',
  news: 'خبر',
};

export const CATEGORY_LABELS = {
  mission: { nav: 'المهام', one: 'مهمة', new: 'مهمة جديدة', empty: 'لا مهام بعد.' },
  activity: { nav: 'الأنشطة', one: 'نشاط', new: 'نشاط جديد', empty: 'لا أنشطة بعد.' },
  news: { nav: 'الأخبار', one: 'خبر', new: 'خبر جديد', empty: 'لا أخبار بعد.' },
};

export const MONTHS_AR = [
  'كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران',
  'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول',
];

export const STATUS = {
  draft: 'مسودة',
  pending: 'بانتظار الموافقة',
  published: 'منشور',
};

// A YYYY-MM-DD string for a Date in the user's own timezone (not UTC, which
// is still "yesterday" in Lebanon until 02:00/03:00).
export const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayIso = () => isoDate(new Date());

// A whole number from the URL within [min, max], else the fallback - so a
// hand-edited ?month=13 or ?year=abc can't break a report page.
export const urlInt = (value, min, max, fallback) => {
  const n = Number(value);
  return value != null && value !== '' && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

// The server sends SQLite timestamps as "YYYY-MM-DD HH:MM:SS" in UTC with no
// zone marker; mark them as UTC so the browser converts them to local time.
// A bare YYYY-MM-DD is read as a calendar day, the same everywhere.
const toDate = (value) => {
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(`${s}T12:00:00`);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(s)) return new Date(`${s.replace(' ', 'T')}Z`);
  return new Date(value);
};
const fmt = (value, options) => {
  if (!value) return '';
  const d = toDate(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ar-LB', { numberingSystem: 'latn', ...options });
};

export const formatDate = (value) => fmt(value, { year: 'numeric', month: 'long', day: 'numeric' });
export const formatWeekday = (value) => fmt(value, { weekday: 'long' });
export const formatDayMonth = (value) => fmt(value, { day: 'numeric', month: 'long' });

// A shift's start/end time comes back as a full ISO datetime
// ("1970-01-01T20:30:00.000Z") since it's stored as a TIME-only column -
// pull the HH:MM out and render it as "٨:٣٠ م" / "٨:٣٠ ص".
export const formatTime = (value) => {
  const m = String(value || '').match(/(\d{2}):(\d{2})/);
  if (!m) return '';
  const h = Number(m[1]);
  const period = h < 12 ? 'ص' : 'م';
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${m[2]} ${period}`;
};
