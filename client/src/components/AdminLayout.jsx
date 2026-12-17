import { useEffect, useState, Suspense } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { LayoutDashboard, FileText, BarChart3, Siren, Image, Users, Package, ClipboardList, HandCoins, Stethoscope, Activity, MessagesSquare, Settings, UserCog, LogOut, ExternalLink, Menu, X, WandSparkles, UserRound, Ruler, Tags, Wrench, Wallet, Truck, Clock, Droplet, Gift, CalendarRange, FileSignature, HeartPulse, ShieldCheck, PackagePlus, Boxes, ScrollText, FileBarChart, UsersRound, ChevronDown } from 'lucide-react';
import { api, logout } from '../lib/api.js';
import { useSettings } from '../App.jsx';
import { LOGO } from '../lib/brand.js';

// Each item: [path, label, Icon, adminOnly, pageKey]. adminOnly items
// (settings/users) are admin-role-exclusive regardless of permissions.
// Everything else with a pageKey needs that exact page granted (see
// Users.jsx's per-page picker) unless the user is an admin. A null pageKey
// (the dashboard) is always visible to any logged-in user. pageKey matches
// the path's last segment, and must stay in sync with PAGE_GROUPS in
// Users.jsx and the route gating in server/src/routes/admin.js.
// Any equipment permission opens the read-only pages of that section.
const EQ_VIEW = ['equipment', 'equipment-handle', 'equipment-types'];
// Grouped by what people do, not by table: daily work first, then reports,
// stock, community services, and the lookup lists and system pages last.
const GROUPS = [
  { key: 'home', title: null, items: [
    ['/admin', 'نظرة عامة', LayoutDashboard, false, null],
  ] },
  { key: 'content', title: 'المحتوى والتواصل', items: [
    ['/admin/posts', 'المنشورات', FileText, false, 'posts'],
    ['/admin/generator', 'مولّد الصور', WandSparkles, false, 'generator'],
    ['/admin/gallery', 'معرض الصور', Image, false, 'gallery'],
    ['/admin/messages', 'الرسائل', MessagesSquare, false, 'messages'],
  ] },
  { key: 'field', title: 'الفريق والعمل الميداني', items: [
    ['/admin/team', 'أعضاء الفريق', Users, false, 'team'],
    ['/admin/service-logs', 'سجلّ الخدمات', Activity, false, 'service-logs'],
    ['/admin/schedule', 'جدول المناوبات', Clock, false, 'schedule'],
    ['/admin/documents', 'المحاضر والنماذج', FileSignature, false, 'documents'],
  ] },
  { key: 'reports', title: 'التقارير', items: [
    ['/admin/reports', 'التقارير الشهرية', BarChart3, false, 'reports'],
    ['/admin/yearly-report', 'التقرير السنوي', CalendarRange, false, 'yearly-report'],
    ['/admin/member-reports', 'تقارير المسعفين', UserRound, false, 'member-reports'],
    ['/admin/inventory-report', 'تقرير المخزون', FileBarChart, false, 'inventory-report'],
    ['/admin/equipment-reports', 'تقارير العُهد', FileBarChart, false, EQ_VIEW],
  ] },
  { key: 'stock', title: 'المخزون الطبي', items: [
    ['/admin/inventory', 'المواد الطبية', Package, false, 'inventory'],
    ['/admin/inventory-usage', 'سجلّ الاستخدام', ClipboardList, false, 'inventory-usage'],
    ['/admin/loaned-items', 'الإعارات', HandCoins, false, 'loaned-items'],
    ['/admin/inventory-assets', 'الأصول الثابتة', Wrench, false, 'inventory-assets'],
  ] },
  { key: 'equipment', title: 'العُهد والتجهيزات', items: [
    ['/admin/equipment', 'لوحة العُهد', ShieldCheck, false, EQ_VIEW],
    ['/admin/equipment-issue', 'تسليم عهدة جديدة', PackagePlus, false, 'equipment-handle'],
    ['/admin/equipment-custody', 'عُهد الأعضاء', UsersRound, false, EQ_VIEW],
    ['/admin/equipment-log', 'سجل الحركات', ScrollText, false, EQ_VIEW],
    ['/admin/equipment-types', 'أنواع التجهيزات والمخزون', Boxes, false, 'equipment-types'],
  ] },
  { key: 'ambulance', title: 'سيارة الإسعاف', items: [
    ['/admin/ambulance-finance', 'الإيرادات والمصروفات', Wallet, false, 'ambulance-finance'],
    ['/admin/ambulance-assets', 'معدات السيارة', Truck, false, 'ambulance-assets'],
  ] },
  { key: 'community', title: 'الخدمات المجتمعية', items: [
    ['/admin/community-donations', 'الخدمات العينية', Gift, false, 'community-donations'],
    ['/admin/donation-item-types', 'مخزون الخدمات العينية', Boxes, false, 'donation-item-types'],
    ['/admin/blood-donations', 'التبرع بالدم', Droplet, false, 'blood-donations'],
    ['/admin/blood-donors', 'سجلّ متبرعي الدم', HeartPulse, false, 'blood-donations'],
  ] },
  { key: 'lists', title: 'القوائم المرجعية', items: [
    ['/admin/mission-types', 'أنواع المهام', Siren, false, 'mission-types'],
    ['/admin/service-types', 'أنواع الخدمات', Stethoscope, false, 'service-types'],
    ['/admin/inventory-categories', 'فئات المخزون', Tags, false, 'inventory-categories'],
    ['/admin/inventory-units', 'وحدات القياس', Ruler, false, 'inventory-units'],
    ['/admin/ambulance-categories', 'فئات مالية السيارة', Tags, false, 'ambulance-categories'],
  ] },
  { key: 'system', title: 'النظام', items: [
    ['/admin/users', 'المستخدمون والصلاحيات', UserCog, true, null],
    ['/admin/settings', 'إعدادات الموقع', Settings, true, null],
  ] },
];

const TITLES = Object.fromEntries(GROUPS.flatMap((g) => g.items.map(([to, label]) => [to, label])));
TITLES['/admin/posts/new'] = 'منشور جديد';
TITLES['/admin/generator'] = 'مولّد الصور';

export const useAdmin = () => useOutletContext();

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { settings } = useSettings();
  const [user, setUser] = useState(null);
  const [open, setOpen] = useState(false);
  // Sections the user folded away, remembered on this device.
  const [collapsed, setCollapsed] = useState(() => {
    try { return JSON.parse(localStorage.getItem('risala.nav.collapsed') || '[]'); } catch { return []; }
  });
  const toggleGroup = (key) => setCollapsed((list) => {
    const next = list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
    try { localStorage.setItem('risala.nav.collapsed', JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });

  useEffect(() => {
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => navigate('/admin/login', { replace: true }));
  }, [navigate]);

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    const t = TITLES[location.pathname] || (location.pathname.startsWith('/admin/posts/') ? 'تحرير منشور' : null);
    document.title = t ? `${t} — لوحة التحكم` : 'لوحة التحكم';
  }, [location.pathname]);

  if (!user) return <div className="admin-loading"><span className="loader" /> جارٍ التحميل…</div>;
  const isAdmin = user.role === 'admin';
  const permissions = Array.isArray(user.permissions) ? user.permissions : [];
  const canSee = ([, , , adminOnly, pageKey]) => isAdmin || (!adminOnly && (!pageKey
    || (Array.isArray(pageKey) ? pageKey.some((k) => permissions.includes(k)) : permissions.includes(pageKey))));
  // The nav entry for this path (or its parent, e.g. /admin/posts/12 ->
  // /admin/posts); an editor opening a page that wasn't granted sees a notice
  // instead of a page whose every request is refused.
  const entry = GROUPS.flatMap((g) => g.items)
    .filter(([to]) => to !== '/admin' && (location.pathname === to || location.pathname.startsWith(`${to}/`)))
    .sort((a, b) => b[0].length - a[0].length)[0];
  const allowed = !entry || canSee(entry);
  const title = TITLES[location.pathname]
    || (location.pathname.startsWith('/admin/posts/') ? 'تحرير منشور'
      : location.pathname.startsWith('/admin/documents/') ? 'تعبئة نموذج'
        : 'مركز الإدارة');

  return (
    <div className="admin">
      <aside className={`admin-side ${open ? 'open' : ''}`}>
        <div className="admin-side-head">
          <span className="admin-logo"><img src={settings.logo_url || LOGO} alt="" /></span>
          <div>
            <div className="admin-title">لوحة التحكم</div>
            <span className="admin-kicker" title={settings.line1 || ''}>{settings.line1 || 'مركز الإدارة'}</span>
          </div>
          <button type="button" className="admin-close" onClick={() => setOpen(false)} aria-label="إغلاق القائمة"><X size={20} aria-hidden="true" /></button>
        </div>

        <nav className="admin-nav" aria-label="قائمة الإدارة">
          {GROUPS.map((g) => {
            const items = g.items.filter(canSee);
            if (items.length === 0) return null;
            const links = items.map(([to, label, Icon]) => (
              <NavLink key={to} to={to} end={to === '/admin'}>
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ));
            if (!g.title) return <div key={g.key} className="admin-nav-group">{links}</div>;
            // The section holding the open page always stays open.
            const current = items.includes(entry);
            const isOpen = current || !collapsed.includes(g.key);
            return (
              <div key={g.key} className={`admin-nav-group${isOpen ? ' is-open' : ''}${current ? ' is-current' : ''}`}>
                <button
                  type="button"
                  className="admin-nav-title"
                  aria-expanded={isOpen}
                  aria-controls={`nav-${g.key}`}
                  onClick={() => !current && toggleGroup(g.key)}
                >
                  <span>{g.title}</span>
                  <small className="admin-nav-count">{items.length}</small>
                  <ChevronDown size={14} aria-hidden="true" className="admin-nav-chevron" />
                </button>
                <div id={`nav-${g.key}`} className="admin-nav-items" hidden={!isOpen}>{links}</div>
              </div>
            );
          })}
        </nav>

        <div className="admin-user">
          <div className="admin-avatar">{user.display_name?.trim()?.charAt(0)}</div>
          <span>
            {user.display_name}
            <small>{isAdmin ? 'مدير النظام' : 'محرّر'}</small>
          </span>
          <div className="admin-user-actions">
            <a href="/" target="_blank" rel="noreferrer" title="عرض الموقع" aria-label="عرض الموقع"><ExternalLink size={17} aria-hidden="true" /></a>
            <button type="button" title="تسجيل الخروج" aria-label="تسجيل الخروج" onClick={async () => { await logout(); navigate('/admin/login'); }}><LogOut size={17} aria-hidden="true" /></button>
          </div>
        </div>
      </aside>

      <section className="admin-main">
        <div className="admin-mobilebar">
          <button type="button" onClick={() => setOpen(true)} aria-label="فتح القائمة"><Menu size={20} aria-hidden="true" /></button>
          <strong>{title}</strong>
        </div>
        <div className="admin-topbar">
          <nav className="admin-crumbs" aria-label="المسار">
            <span>الإدارة</span>
            <span aria-hidden="true">/</span>
            <strong>{title}</strong>
          </nav>
          <div className="admin-topbar-side">
            <span className="admin-topbar-date">{new Intl.DateTimeFormat('ar-LB-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Beirut' }).format(new Date())}</span>
            <a className="admin-topbar-link" href="/" target="_blank" rel="noreferrer"><ExternalLink size={15} aria-hidden="true" /> عرض الموقع</a>
          </div>
        </div>
        {allowed ? (
          <Suspense fallback={<div className="admin-loading"><span className="loader" /> جارٍ التحميل…</div>}>
            <Outlet context={{ user, isAdmin, permissions }} />
          </Suspense>
        ) : (
          <div className="empty-panel" role="alert">
            <h2>لا تملك صلاحية هذه الصفحة</h2>
            <p>اطلب من مدير النظام منحك الوصول إليها، أو اختر صفحة من القائمة.</p>
          </div>
        )}
      </section>

      {open && <button type="button" className="admin-backdrop" aria-label="إغلاق القائمة" onClick={() => setOpen(false)} />}
    </div>
  );
}
