import { useDialog } from '../../components/admin/Dialog.jsx';
import { useEffect, useRef, useState } from 'react';
import { UserPlus, ShieldCheck, KeyRound, Power, X, Check, UserCog, Users as UsersIcon, LockKeyhole } from 'lucide-react';
import { useLoad } from '../../App.jsx';
import { useAdmin } from '../../components/AdminLayout.jsx';
import { api } from '../../lib/api.js';
import { AdminHead } from '../../components/admin/AdminPage.jsx';
import { StatTiles, FilterBar, ChipFilter, EmptyPanel } from '../../components/admin/DataPage.jsx';

// Every grantable admin page, grouped the same way as the sidebar nav.
// Keep in sync with MODULE_KEYS in server/src/routes/admin.js and the nav
// paths (and pageKey column) in AdminLayout.jsx.
const PAGE_GROUPS = [
  ['المحتوى والتواصل', [
    ['posts', 'المنشورات'],
    ['generator', 'مولّد الصور'],
    ['gallery', 'معرض الصور (عرض فقط)'],
    ['messages', 'الرسائل'],
  ]],
  ['الفريق والعمل الميداني', [
    ['team', 'أعضاء الفريق (عرض فقط)'],
    ['service-logs', 'سجلّ الخدمات'],
    ['schedule', 'جدول المناوبات'],
    ['documents', 'المحاضر والنماذج'],
  ]],
  ['التقارير', [
    ['reports', 'التقارير الشهرية'],
    ['yearly-report', 'التقرير السنوي'],
    ['member-reports', 'تقارير المسعفين'],
    ['inventory-report', 'تقرير المخزون'],
  ]],
  ['المخزون الطبي', [
    ['inventory', 'المواد الطبية'],
    ['inventory-usage', 'سجلّ الاستخدام'],
    ['loaned-items', 'الإعارات'],
    ['inventory-assets', 'الأصول الثابتة'],
  ]],
  ['العُهد والتجهيزات', [
    ['equipment', 'عرض العُهد والتقارير (قراءة فقط)'],
    ['equipment-handle', 'مسؤول مخوّل: تسليم واسترجاع وتبديل'],
    ['equipment-types', 'أنواع التجهيزات والمخزون'],
  ]],
  ['سيارة الإسعاف', [
    ['ambulance-finance', 'الإيرادات والمصروفات'],
    ['ambulance-assets', 'معدات السيارة'],
  ]],
  ['الخدمات المجتمعية', [
    ['community-donations', 'الخدمات العينية'],
    ['donation-item-types', 'مخزون الخدمات العينية'],
    ['blood-donations', 'التبرع بالدم وسجلّ المتبرعين'],
  ]],
  ['القوائم المرجعية', [
    ['mission-types', 'أنواع المهام'],
    ['service-types', 'أنواع الخدمات'],
    ['inventory-categories', 'فئات المخزون'],
    ['inventory-units', 'وحدات القياس'],
    ['ambulance-categories', 'فئات مالية السيارة'],
  ]],
];
// Editors can add and edit on the pages they are given; deleting, publishing,
// and changing the team, gallery, settings and users are for admins only.
const PAGE_LABELS = Object.fromEntries(PAGE_GROUPS.flatMap(([, pages]) => pages));
const ALL_KEYS = PAGE_GROUPS.flatMap(([, pages]) => pages.map(([k]) => k));

const EMPTY = { username: '', display_name: '', password: '', role: 'editor', permissions: [] };

// Role choice as two clear cards instead of a bare select.
function RolePicker({ value, onChange, disabled }) {
  const roles = [
    ['editor', 'محرّر', 'يعمل في الصفحات التي تختارها له فقط: يضيف ويعدّل، ويرسل المنشورات للمراجعة.', UserCog],
    ['admin', 'مدير', 'صلاحية كاملة: النشر والحذف، والفريق والمعرض، والإعدادات والمستخدمين.', ShieldCheck],
  ];
  return (
    <div className="role-picker" role="radiogroup" aria-label="الدور">
      {roles.map(([key, title, text, Icon]) => (
        <button key={key} type="button" role="radio" aria-checked={value === key} disabled={disabled} className={`role-card${value === key ? ' on' : ''}`} onClick={() => onChange(key)}>
          <span className="role-card-icon"><Icon size={20} aria-hidden="true" /></span>
          <span className="role-card-text"><strong>{title}</strong><span>{text}</span></span>
          <span className="role-card-check" aria-hidden="true"><Check size={14} /></span>
        </button>
      ))}
    </div>
  );
}

// Pages an editor may open: one card per sidebar section, each with its own
// "all" switch and a count, plus all / none for the whole list.
function PermissionPicker({ role, permissions, onChange }) {
  if (role === 'admin') {
    return <p className="perm-admin-note"><ShieldCheck size={16} aria-hidden="true" /> المدير يصل إلى كل الصفحات تلقائياً، فلا حاجة لاختيارها.</p>;
  }
  const has = (k) => permissions.includes(k);
  const setGroup = (keys, on) => onChange(on ? [...new Set([...permissions, ...keys])] : permissions.filter((k) => !keys.includes(k)));
  return (
    <div className="perm-picker2">
      <div className="perm-toolbar">
        <span><strong>{permissions.length}</strong> من {ALL_KEYS.length} صفحة</span>
        <button type="button" className="link" onClick={() => onChange([...ALL_KEYS])}>تحديد الكل</button>
        <button type="button" className="link" onClick={() => onChange([])}>إلغاء الكل</button>
      </div>
      <div className="perm-grid">
        {PAGE_GROUPS.map(([group, pages]) => {
          const keys = pages.map(([k]) => k);
          const n = keys.filter(has).length;
          return (
            <fieldset key={group} className={`perm-card${n ? ' has' : ''}`}>
              <legend className="perm-card-head">
                <label>
                  <input type="checkbox" checked={n === keys.length} ref={(el) => { if (el) el.indeterminate = n > 0 && n < keys.length; }} onChange={(e) => setGroup(keys, e.target.checked)} />
                  <strong>{group}</strong>
                </label>
                <span className="perm-count">{n}/{keys.length}</span>
              </legend>
              {pages.map(([key, label]) => (
                <label key={key} className="perm-item">
                  <input type="checkbox" checked={has(key)} onChange={() => onChange(has(key) ? permissions.filter((k) => k !== key) : [...permissions, key])} />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}

// A centred dialog used for adding a user, permissions and passwords.
function Modal({ title, sub, icon: Icon, onClose, busy, children, footer, wide, onSubmit }) {
  const panel = useRef(null);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.querySelector('input:not([type=checkbox]), button')?.focus();
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose, busy]);
  return (
    <div className="um-modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <form className={`um-panel${wide ? ' wide' : ''}`} ref={panel} onSubmit={onSubmit}>
        <header className="um-head">
          <span className="um-icon"><Icon size={20} aria-hidden="true" /></span>
          <div className="um-titles"><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
          <button type="button" className="post-dialog-close" onClick={onClose} disabled={busy} aria-label="إغلاق"><X size={20} aria-hidden="true" /></button>
        </header>
        <div className="um-body">{children}</div>
        <footer className="um-foot">{footer}</footer>
      </form>
    </div>
  );
}

function initials(u) {
  return (u.display_name || u.username || '?').trim().charAt(0).toUpperCase();
}

export default function Users() {
  const { confirm, notify } = useDialog();
  const { user } = useAdmin();
  const { data, error, loading, reload } = useLoad('/admin/users', []);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null); // new user form while open
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);
  const [pw, setPw] = useState(null); // { id, username, value, confirm }
  const [pwError, setPwError] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [perm, setPerm] = useState(null); // { id, username, role, permissions }
  const [permBusy, setPermBusy] = useState(false);

  const q = search.trim().toLowerCase();
  const rows = data.filter((u) => (filter === 'all'
    || (filter === 'admin' && u.role === 'admin')
    || (filter === 'editor' && u.role !== 'admin')
    || (filter === 'disabled' && !u.active))
    && (!q || [u.username, u.display_name].some((v) => v && String(v).toLowerCase().includes(q))));
  const count = (fn) => data.filter(fn).length;

  async function create(e) {
    e.preventDefault();
    if (creating) return;
    setFormError('');
    if (form.password.length < 8) { setFormError('كلمة المرور 8 أحرف على الأقل'); return; }
    setCreating(true);
    try {
      await api('/admin/users', { method: 'POST', body: form });
      setForm(null);
      reload();
      notify(`تمت إضافة ${form.display_name || form.username}.`);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function toggleActive(u) {
    if (u.active && !(await confirm(`تعطيل حساب ${u.display_name || u.username}؟ لن يتمكّن من الدخول حتى تعيد تفعيله.`, { danger: true }))) return;
    await api(`/admin/users/${u.id}`, { method: 'PUT', body: { active: !u.active } }).then(reload).catch((err) => notify(err.message));
  }

  async function savePermissions(e) {
    e.preventDefault();
    setPermBusy(true);
    try {
      await api(`/admin/users/${perm.id}`, { method: 'PUT', body: { role: perm.role, permissions: perm.permissions } });
      setPerm(null);
      reload();
    } catch (err) {
      notify(err.message);
    } finally {
      setPermBusy(false);
    }
  }

  async function savePassword(e) {
    e.preventDefault();
    setPwError('');
    if (pw.value.length < 8) { setPwError('كلمة المرور 8 أحرف على الأقل'); return; }
    if (pw.value !== pw.confirm) { setPwError('كلمتا المرور غير متطابقتين'); return; }
    setPwBusy(true);
    try {
      await api(`/admin/users/${pw.id}`, { method: 'PUT', body: { password: pw.value } });
      setPw(null);
      reload();
      notify(`تم تغيير كلمة مرور ${pw.username}.`);
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <>
      <AdminHead
        kicker="النظام"
        title="المستخدمون والصلاحيات"
        subtitle="من يدخل لوحة التحكم، وما الصفحات التي يعمل فيها كل محرّر. النشر والحذف وتعديل الفريق والمعرض والإعدادات والمستخدمين للمدير فقط."
        actions={<button type="button" className="btn primary" onClick={() => { setFormError(''); setForm({ ...EMPTY }); }}><UserPlus size={16} aria-hidden="true" /> مستخدم جديد</button>}
      />

      <StatTiles items={[
        { label: 'كل الحسابات', value: data.length },
        { label: 'مدراء', value: count((u) => u.role === 'admin'), tone: 'gold', sub: 'صلاحية كاملة' },
        { label: 'محرّرون', value: count((u) => u.role !== 'admin'), tone: 'ok', sub: 'صفحات محدّدة' },
        { label: 'حسابات معطّلة', value: count((u) => !u.active), tone: 'danger', sub: 'لا تستطيع الدخول' },
      ]} />

      <FilterBar search={search} onSearch={setSearch} placeholder="ابحث باسم المستخدم أو الاسم">
        <ChipFilter label="تصفية" value={filter} onChange={setFilter} options={[
          ['all', 'الكل', data.length],
          ['admin', 'مدراء', count((u) => u.role === 'admin')],
          ['editor', 'محرّرون', count((u) => u.role !== 'admin')],
          ['disabled', 'معطّلة', count((u) => !u.active)],
        ]} />
      </FilterBar>

      {error && <p className="error">{error}</p>}
      {!loading && data.length > 0 && rows.length === 0 && <EmptyPanel icon={UsersIcon} title="لا نتائج مطابقة" text="جرّب كلمة بحث أخرى، أو غيّر التصفية." />}

      <div className="user-grid">
        {rows.map((u) => {
          const isMe = u.id === user.id;
          const perms = u.permissions || [];
          return (
            <article key={u.id} className={`user-card${u.active ? '' : ' is-off'}${u.role === 'admin' ? ' is-admin' : ''}`}>
              <header className="user-card-head">
                <span className="user-avatar" aria-hidden="true">{initials(u)}</span>
                <div className="user-id">
                  <strong>{u.display_name || u.username}{isMe && <span className="me-badge">أنت</span>}</strong>
                  <bdi dir="ltr">@{u.username}</bdi>
                </div>
                <div className="user-badges">
                  <span className={`role-badge role-${u.role}`}>{u.role === 'admin' ? <ShieldCheck size={13} aria-hidden="true" /> : <UserCog size={13} aria-hidden="true" />} {u.role === 'admin' ? 'مدير' : 'محرّر'}</span>
                  <span className={`status ${u.active ? 'published' : 'draft'}`}>{u.active ? 'فعّال' : 'معطّل'}</span>
                </div>
              </header>

              <div className="user-perms">
                <p className="user-perms-label">الصفحات المسموحة</p>
                {u.role === 'admin' ? (
                  <p className="user-perms-all"><ShieldCheck size={15} aria-hidden="true" /> كل الصفحات</p>
                ) : perms.length ? (
                  <div className="user-perm-chips">
                    {perms.slice(0, 6).map((k) => <span key={k}>{PAGE_LABELS[k] || k}</span>)}
                    {perms.length > 6 && <span className="more">+{perms.length - 6}</span>}
                  </div>
                ) : (
                  <p className="user-perms-none">لم تُحدَّد صفحات بعد، فلن يرى هذا المحرّر شيئاً.</p>
                )}
              </div>

              <footer className="user-actions">
                <button type="button" className="btn" onClick={() => setPerm({ id: u.id, username: u.username, name: u.display_name, role: u.role, permissions: perms })}>
                  <ShieldCheck size={15} aria-hidden="true" /> الصلاحيات
                </button>
                <button type="button" className="btn" onClick={() => { setPwError(''); setPw({ id: u.id, username: u.username, value: '', confirm: '' }); }}>
                  <KeyRound size={15} aria-hidden="true" /> كلمة المرور
                </button>
                {!isMe && (
                  <button type="button" className={`btn ${u.active ? 'danger' : 'outline'}`} onClick={() => toggleActive(u)}>
                    <Power size={15} aria-hidden="true" /> {u.active ? 'تعطيل' : 'تفعيل'}
                  </button>
                )}
              </footer>
            </article>
          );
        })}
      </div>

      {form && (
        <Modal
          wide
          icon={UserPlus}
          title="مستخدم جديد"
          sub="أنشئ الحساب، ثم سلّم اسم المستخدم وكلمة المرور لصاحبه."
          busy={creating}
          onClose={() => setForm(null)}
          onSubmit={create}
          footer={(
            <>
              {formError ? <p className="error" role="alert">{formError}</p> : <span />}
              <div className="um-foot-actions">
                <button type="button" className="btn" onClick={() => setForm(null)} disabled={creating}>إلغاء</button>
                <button className="btn primary" disabled={creating}><UserPlus size={15} aria-hidden="true" /> {creating ? 'جارٍ الإضافة…' : 'إضافة المستخدم'}</button>
              </div>
            </>
          )}
        >
          <div className="field-row">
            <label className="field"><span>اسم المستخدم (بالإنجليزية)</span>
              <input dir="ltr" required autoComplete="off" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            </label>
            <label className="field"><span>الاسم الظاهر</span>
              <input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
            </label>
          </div>
          <label className="field"><span>كلمة المرور</span>
            <input dir="ltr" type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <small className="field-help">8 أحرف على الأقل.</small>
          </label>
          <div className="field"><span>الدور</span>
            <RolePicker value={form.role} onChange={(role) => setForm({ ...form, role })} />
          </div>
          <div className="field"><span>الصفحات المسموح الوصول إليها</span>
            <PermissionPicker role={form.role} permissions={form.permissions} onChange={(permissions) => setForm({ ...form, permissions })} />
          </div>
        </Modal>
      )}

      {perm && (
        <Modal
          wide
          icon={ShieldCheck}
          title="الصلاحيات"
          sub={<>الدور والصفحات لـ <bdi dir="ltr">{perm.username}</bdi></>}
          busy={permBusy}
          onClose={() => setPerm(null)}
          onSubmit={savePermissions}
          footer={(
            <>
              <span className="muted">{perm.id === user.id ? 'لا يمكنك تغيير دورك بنفسك.' : ''}</span>
              <div className="um-foot-actions">
                <button type="button" className="btn" onClick={() => setPerm(null)} disabled={permBusy}>إلغاء</button>
                <button className="btn primary" disabled={permBusy}><Check size={15} aria-hidden="true" /> {permBusy ? 'جارٍ الحفظ…' : 'حفظ الصلاحيات'}</button>
              </div>
            </>
          )}
        >
          <div className="field"><span>الدور</span>
            <RolePicker value={perm.role} onChange={(role) => setPerm({ ...perm, role })} disabled={perm.id === user.id} />
          </div>
          <div className="field"><span>الصفحات المسموح الوصول إليها</span>
            <PermissionPicker role={perm.role} permissions={perm.permissions} onChange={(permissions) => setPerm({ ...perm, permissions })} />
          </div>
        </Modal>
      )}

      {pw && (
        <Modal
          icon={LockKeyhole}
          title="كلمة مرور جديدة"
          sub={<>لحساب <bdi dir="ltr">{pw.username}</bdi>. ستُغلق جلساته المفتوحة على الأجهزة الأخرى.</>}
          busy={pwBusy}
          onClose={() => setPw(null)}
          onSubmit={savePassword}
          footer={(
            <>
              {pwError ? <p className="error" role="alert">{pwError}</p> : <span />}
              <div className="um-foot-actions">
                <button type="button" className="btn" onClick={() => setPw(null)} disabled={pwBusy}>إلغاء</button>
                <button className="btn primary" disabled={pwBusy}><KeyRound size={15} aria-hidden="true" /> {pwBusy ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}</button>
              </div>
            </>
          )}
        >
          <label className="field"><span>كلمة المرور الجديدة</span>
            <input dir="ltr" type="password" autoComplete="new-password" required minLength={8} value={pw.value} onChange={(e) => setPw({ ...pw, value: e.target.value })} />
          </label>
          <label className="field"><span>تأكيد كلمة المرور</span>
            <input dir="ltr" type="password" autoComplete="new-password" required minLength={8} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          </label>
        </Modal>
      )}
    </>
  );
}
