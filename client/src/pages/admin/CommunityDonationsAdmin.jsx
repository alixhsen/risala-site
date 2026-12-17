import { useDialog } from '../../components/admin/Dialog.jsx';
import { useMemo, useState } from 'react';
import { Pencil, Trash2, Plus, Gift, Check, X, FileSpreadsheet, EyeOff } from 'lucide-react';
import { useLoad } from '../../App.jsx';
import { AdminHead, FormSection, SaveBar } from '../../components/admin/AdminPage.jsx';
import { StatTiles, FilterBar, EmptyPanel, IconButton } from '../../components/admin/DataPage.jsx';
import { api, formatDate, todayIso } from '../../lib/api.js';
import { toCsv, downloadCsv } from '../../lib/csv.js';
import { useAdmin } from '../../components/AdminLayout.jsx';

const EMPTY = () => ({ item_name: '', item_detail: '', quantity: 1, team_member_id: '', recipient_name: '', donation_date: todayIso(), notes: '' });

// In-kind aid handed out to the community (medicine, baby diapers, infant
// formula...). The item is typed freely; names from the item list are
// offered as suggestions. Recording a donation does not change any stock.
export default function CommunityDonationsAdmin() {
  const { isAdmin } = useAdmin();
  const { confirm, notify } = useDialog();
  const types = useLoad('/admin/donation-item-types', []);
  const team = useLoad('/admin/team', []);
  const { data, error, reload } = useLoad('/admin/community-donations', []);
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const now = new Date();
  const thisMonth = useMemo(() => data.filter((d) => {
    const dt = new Date(d.donation_date);
    return dt.getMonth() === now.getMonth() && dt.getFullYear() === now.getFullYear();
  }), [data]);

  const topType = useMemo(() => {
    const counts = new Map();
    for (const d of data) counts.set(d.item_type_name, (counts.get(d.item_type_name) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  }, [data]);

  const totalQuantity = useMemo(() => data.reduce((s, d) => s + (Number(d.quantity) || 0), 0), [data]);
  // Suggestions: the item list plus names already used in past donations.
  const itemNames = useMemo(() => [...new Set([
    ...types.data.filter((t) => t.active).map((t) => t.name),
    ...data.map((d) => d.item_name),
  ].filter(Boolean))], [types.data, data]);
  const usedNames = useMemo(() => [...new Set(data.map((d) => d.item_name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar')), [data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((d) => {
      if (typeFilter && d.item_type_name !== typeFilter) return false;
      if (!q) return true;
      return [d.item_type_name, d.item_detail, d.team_member_name, d.recipient_name, d.notes].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [data, typeFilter, search]);

  function exportRows() {
    const columns = [
      { label: 'التاريخ', value: (d) => String(d.donation_date).slice(0, 10) },
      { label: 'الصنف', value: 'item_type_name' },
      { label: 'تفاصيل الصنف', value: 'item_detail' },
      { label: 'الكمية', value: 'quantity' },
      { label: 'المتبرّع (عضو الفريق)', value: 'team_member_name' },
      { label: 'المستفيد', value: 'recipient_name' },
      { label: 'ملاحظات', value: 'notes' },
    ];
    const stamp = todayIso();
    downloadCsv(`خدمات-عينية-${stamp}`, toCsv(columns, rows));
  }

  async function save(e) {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      if (form.id) await api(`/admin/community-donations/${form.id}`, { method: 'PUT', body: form });
      else await api('/admin/community-donations', { method: 'POST', body: form });
      setForm(null);
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(d) {
    if (!(await confirm(`حذف تبرّع "${d.item_type_name}" نهائياً؟`, { danger: true }))) return;
    await api(`/admin/community-donations/${d.id}`, { method: 'DELETE' }).catch((err) => notify(err.message));
    reload();
  }

  return (
    <>
      <AdminHead
        kicker="الخدمات المجتمعية"
        title="الخدمات العينية"
        subtitle="سجّل المساعدات العينية التي يوزّعها الفريق (دواء، حفاضات أطفال، حليب أطفال…) ومن أعطاها ومن استلمها."
        actions={(
          <>
            <button type="button" className="btn" onClick={exportRows} disabled={rows.length === 0} title="تصدير التبرعات المعروضة في القائمة">
              <FileSpreadsheet size={16} aria-hidden="true" /> تصدير CSV
            </button>
            <button type="button" className="btn primary" onClick={() => { setFormError(''); setForm(EMPTY()); }}><Plus size={16} aria-hidden="true" /> تبرّع جديد</button>
          </>
        )}
      />

      <StatTiles items={[
        { label: 'عدد التبرعات', value: data.length, tone: 'brand' },
        { label: 'إجمالي الكميات الموزّعة', value: totalQuantity, tone: 'gold' },
        { label: 'تبرعات هذا الشهر', value: thisMonth.length, tone: 'ok' },
        { label: 'الأكثر توزيعاً', value: topType?.[0] || '—', sub: topType ? `${topType[1]} تبرّع` : 'لا بيانات بعد', tone: 'warn' },
      ]} />

      {error && <p className="error">{error}</p>}

      {form && (
        <form className="drawer-form" onSubmit={save}>
          <FormSection icon={Gift} title={form.id ? 'تعديل تبرّع' : 'تبرّع جديد'} help="اكتب الصنف، وأضف تفاصيله إن لزم (مثل اسم الدواء).">
            <div className="field-row">
              <label className="field"><span>الصنف</span>
                <input
                  required
                  maxLength={150}
                  list="donation-item-names"
                  placeholder="مثال: حليب أطفال"
                  value={form.item_name || ''}
                  onChange={(e) => set({ item_name: e.target.value })}
                />
                <datalist id="donation-item-names">{itemNames.map((n) => <option key={n} value={n} />)}</datalist>
                <small className="field-help">اكتب اسم الصنف أو اختره من الاقتراحات.</small>
              </label>
              <label className="field"><span>الكمية</span>
                <input required type="number" min="1" value={form.quantity} onChange={(e) => set({ quantity: e.target.value === '' ? '' : Number(e.target.value) })} />
              </label>
            </div>
            <div className="field-row">
              <label className="field"><span>تفاصيل الصنف</span>
                <input maxLength={150} placeholder="مثال: اسم الدواء أو مقاس الحفاضات" value={form.item_detail || ''} onChange={(e) => set({ item_detail: e.target.value })} />
              </label>
              <label className="field"><span>عضو الفريق المتبرّع</span>
                <select value={form.team_member_id} onChange={(e) => set({ team_member_id: e.target.value })}>
                  <option value="">— غير محدّد —</option>
                  {team.data.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
            </div>
            <div className="field-row">
              <label className="field"><span>التاريخ</span>
                <input required type="date" value={form.donation_date || ''} onChange={(e) => set({ donation_date: e.target.value })} />
              </label>
              <label className="field"><span>اسم المستفيد</span>
                <input maxLength={150} value={form.recipient_name || ''} onChange={(e) => set({ recipient_name: e.target.value })} />
              </label>
            </div>
            <label className="field"><span>ملاحظات</span>
              <textarea rows={2} value={form.notes || ''} onChange={(e) => set({ notes: e.target.value })} />
            </label>
            {formError && <p className="error" role="alert">{formError}</p>}
          </FormSection>
          <SaveBar>
            <button type="button" className="btn" onClick={() => setForm(null)}><X size={15} aria-hidden="true" /> إلغاء</button>
            <button className="btn primary" disabled={busy}><Check size={15} aria-hidden="true" /> {busy ? 'جارٍ الحفظ…' : 'حفظ التبرّع'}</button>
          </SaveBar>
        </form>
      )}

      <FilterBar search={search} onSearch={setSearch} placeholder="ابحث بالصنف أو المتبرّع أو المستفيد أو الملاحظات">
        <label className="field filter-select">
          <span>الصنف</span>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">كل الأصناف</option>
            {usedNames.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </FilterBar>

      {data.length === 0 && <EmptyPanel icon={Gift} title="لا تبرعات مسجّلة بعد" text="أضف أول تبرّع من الزر أعلاه." />}
      {data.length > 0 && rows.length === 0 && <EmptyPanel title="لا نتائج مطابقة" text="جرّب كلمة بحث أخرى، أو غيّر تصفية الصنف." />}

      {rows.length > 0 && (
        <div className="table-wrap admin-table">
          <table>
            <thead><tr><th>التاريخ</th><th>الصنف</th><th>التفاصيل</th><th>الكمية</th><th>عضو الفريق</th><th>المستفيد</th><th>ملاحظات</th><th aria-label="إجراءات"></th></tr></thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td>{formatDate(d.donation_date)}</td>
                  <td><strong>{d.item_type_name}</strong></td>
                  <td>{d.item_detail || '—'}</td>
                  <td><span className="qty">{d.quantity}</span></td>
                  <td>{d.team_member_name || <span className="muted-cell"><EyeOff size={12} aria-hidden="true" /> غير محدّد</span>}</td>
                  <td>{d.recipient_name || '—'}</td>
                  <td className="cell-wrap">{d.notes || '—'}</td>
                  <td className="row-actions-icons">
                    <IconButton icon={Pencil} label="تعديل التبرّع" onClick={() => { setFormError(''); setForm({ ...d, donation_date: d.donation_date ? String(d.donation_date).slice(0, 10) : '', item_name: d.item_name, quantity: d.quantity, team_member_id: d.team_member_id || '' }); }} />
                    {isAdmin && <IconButton icon={Trash2} label="حذف التبرّع" tone="danger" onClick={() => remove(d)} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
