import { useDialog } from '../../components/admin/Dialog.jsx';
import { useMemo, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { Pin, PinOff, Pencil, Trash2, Siren, Activity, Newspaper, FileText, Plus, ExternalLink } from 'lucide-react';
import { useLoad } from '../../App.jsx';
import { useAdmin } from '../../components/AdminLayout.jsx';
import { AdminHead } from '../../components/admin/AdminPage.jsx';
import { StatTiles, FilterBar, ChipFilter, IconButton, EmptyPanel } from '../../components/admin/DataPage.jsx';
import { api, CATEGORIES, CATEGORY_LABELS, STATUS, formatDate } from '../../lib/api.js';

const MAX_PINNED = 3;
const CATEGORY_ICON = { mission: Siren, activity: Activity, news: Newspaper };
const PUBLIC_PATH = { mission: '/missions', activity: '/activities', news: '/news' };

// The content list. Opening a post (or a new one) shows the editor in a
// dialog over this list - it is a child route, rendered by <Outlet>, so a
// link to /admin/posts/12 still opens straight into that post.
export default function Posts() {
  const { confirm, notify } = useDialog();
  const admin = useAdmin();
  const { isAdmin } = admin;
  const navigate = useNavigate();
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const { data, loading, error, reload } = useLoad('/admin/posts', []);
  const pinnedCount = useMemo(() => data.filter((p) => p.pinned).length, [data]);

  const count = (fn) => data.filter(fn).length;
  const q = search.trim();
  const rows = data.filter((p) => (category === 'all' || p.category === category)
    && (status === 'all' || p.status === status)
    && (!q || [p.title, p.summary, p.author, p.mission_type_name].some((v) => v && String(v).includes(q))));

  async function remove(post) {
    if (!(await confirm(`حذف "${post.title}" نهائياً؟`, { danger: true }))) return;
    await api(`/admin/posts/${post.id}`, { method: 'DELETE' }).catch((err) => notify(err.message));
    reload();
  }

  async function togglePin(post) {
    const pin = !post.pinned;
    if (pin && pinnedCount >= MAX_PINNED) {
      notify(`يمكن تثبيت ${MAX_PINNED} منشورات كحد أقصى. ألغِ تثبيت واحد أولاً.`);
      return;
    }
    setBusyId(post.id);
    await api(`/admin/posts/${post.id}/pin`, { method: 'PUT', body: { pinned: pin } }).catch((err) => notify(err.message));
    setBusyId(null);
    reload();
  }

  return (
    <>
      <AdminHead
        kicker="المحتوى والتواصل"
        title="المنشورات"
        subtitle="المهام والأنشطة والأخبار المنشورة على الموقع. اضغط على أي منشور لتعديله."
        actions={Object.entries(CATEGORY_LABELS).map(([key, l], i) => {
          const Icon = CATEGORY_ICON[key];
          return (
            <Link key={key} className={`btn ${i === 0 ? 'primary' : 'outline'}`} to={`/admin/posts/new?category=${key}`}>
              <Plus size={15} aria-hidden="true" /> <Icon size={15} aria-hidden="true" /> {l.new}
            </Link>
          );
        })}
      />

      <StatTiles items={[
        { label: 'كل المنشورات', value: data.length, sub: `${count((p) => p.category === 'mission')} مهمة · ${count((p) => p.category === 'activity')} نشاط · ${count((p) => p.category === 'news')} خبر` },
        { label: 'منشورة على الموقع', value: count((p) => p.status === 'published'), tone: 'ok' },
        { label: 'بانتظار الموافقة', value: count((p) => p.status === 'pending'), tone: 'warn', sub: isAdmin ? 'راجعها وانشرها' : 'لدى المدير' },
        { label: 'مثبّتة في الأعلى', value: `${pinnedCount}/${MAX_PINNED}`, tone: 'gold', sub: pinnedCount >= MAX_PINNED ? 'ألغِ تثبيت واحد لتثبيت آخر' : 'تظهر أولاً في القوائم' },
      ]} />

      <FilterBar search={search} onSearch={setSearch} placeholder="ابحث بالعنوان أو الكاتب أو نوع المهمة">
        <ChipFilter label="القسم" value={category} onChange={setCategory} options={[
          ['all', 'الكل', data.length],
          ...Object.entries(CATEGORIES).map(([k, v]) => [k, v, count((p) => p.category === k)]),
        ]} />
        <ChipFilter label="الحالة" value={status} onChange={setStatus} options={[
          ['all', 'كل الحالات'],
          ...Object.entries(STATUS).map(([k, v]) => [k, v, count((p) => p.status === k)]),
        ]} />
      </FilterBar>

      {error && <p className="error">{error}</p>}
      {!loading && data.length === 0 && <EmptyPanel icon={FileText} title="لا محتوى بعد" text="ابدأ بإضافة مهمة أو نشاط أو خبر من الأزرار أعلاه." />}
      {data.length > 0 && rows.length === 0 && <EmptyPanel title="لا نتائج مطابقة" text="جرّب كلمة بحث أخرى، أو غيّر التصفية." />}

      {rows.length > 0 && (
        <div className="table-wrap admin-table posts-table">
          <table>
            <thead>
              <tr><th>المنشور</th><th>القسم</th><th>الحالة</th><th>التاريخ</th><th aria-label="إجراءات"></th></tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const Icon = CATEGORY_ICON[p.category] || FileText;
                const open = () => navigate(`/admin/posts/${p.id}`);
                return (
                  <tr key={p.id} className={`post-row${p.pinned ? ' is-pinned' : ''}`} onClick={(e) => { if (!e.target.closest('a, button')) open(); }}>
                    <td>
                      <div className="post-cell">
                        <span className="post-thumb">{p.cover_url ? <img src={p.cover_url} alt="" loading="lazy" /> : <Icon size={20} aria-hidden="true" />}</span>
                        <span className="post-cell-text">
                          <Link to={`/admin/posts/${p.id}`} className="post-title">
                            {!!p.pinned && <Pin size={13} className="post-pin" aria-label="مثبّت" />}
                            {p.title}
                          </Link>
                          <small>
                            {p.author}
                            {p.paramedic_count > 0 && ` · ${p.paramedic_count} مشاركين`}
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`cat-chip cat-${p.category}`}><Icon size={13} aria-hidden="true" /> {CATEGORIES[p.category]}</span>
                      {p.mission_type_name && <small className="cat-sub">{p.mission_type_name}</small>}
                    </td>
                    <td><span className={`status ${p.status}`}>{STATUS[p.status]}</span></td>
                    <td className="nowrap">{formatDate(p.event_date || p.updated_at)}</td>
                    <td className="row-actions-icons">
                      {p.status === 'published' && (
                        <a className="icon-btn" href={`${PUBLIC_PATH[p.category]}/${p.id}`} target="_blank" rel="noreferrer" aria-label="عرض على الموقع" title="عرض على الموقع"><ExternalLink size={16} aria-hidden="true" /></a>
                      )}
                      {isAdmin && (
                        <IconButton
                          icon={p.pinned ? PinOff : Pin}
                          label={p.pinned ? 'إلغاء التثبيت' : `تثبيت (${pinnedCount}/${MAX_PINNED})`}
                          tone={p.pinned ? 'brand' : 'default'}
                          disabled={busyId === p.id || (!p.pinned && pinnedCount >= MAX_PINNED)}
                          onClick={() => togglePin(p)}
                        />
                      )}
                      <IconButton icon={Pencil} label="تعديل" onClick={open} />
                      {isAdmin && <IconButton icon={Trash2} label="حذف" tone="danger" onClick={() => remove(p)} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* The editor reads the signed-in user from this same context, so pass it on. */}
      <Outlet context={{ ...admin, reload }} />
    </>
  );
}
