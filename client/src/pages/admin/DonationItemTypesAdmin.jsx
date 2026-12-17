import { useDialog } from '../../components/admin/Dialog.jsx';
import { useMemo, useState } from 'react';
import { Pencil, Trash2, Plus, Gift, Check, X, AlertTriangle, History } from 'lucide-react';
import StockPanel from '../../components/admin/StockPanel.jsx';
import { useLoad } from '../../App.jsx';
import ImageInput from '../../components/ImageInput.jsx';
import { AdminHead, FormSection, SaveBar } from '../../components/admin/AdminPage.jsx';
import { StatTiles, FilterBar, ChipFilter, IconButton, EmptyPanel, Thumb } from '../../components/admin/DataPage.jsx';
import { api, formatDate } from '../../lib/api.js';
import { useAdmin } from '../../components/AdminLayout.jsx';

const EMPTY = { name: '', image_url: '', quantity: 0, expiry_date: '', sort_order: 0, active: true };
const EXPIRY_LABEL = { none: 'لا ينتهي', expired: 'منتهي الصلاحية', expiring: 'قريب الانتهاء', ok: 'صالح' };

function expiryStatus(dateStr) {
  if (!dateStr) return { label: EXPIRY_LABEL.none, cls: 'none', key: 'none' };
  const days = (new Date(dateStr) - new Date(new Date().toDateString())) / 86400000;
  if (days < 0) return { label: EXPIRY_LABEL.expired, cls: 'expired', key: 'expired' };
  if (days <= 30) return { label: EXPIRY_LABEL.expiring, cls: 'expiring', key: 'expiring' };
  return { label: EXPIRY_LABEL.ok, cls: 'ok', key: 'ok' };
}

// Donation items (دواء، حفاضات أطفال، حليب أطفال...) with a photo, the
// quantity on hand and an optional expiry. The quantity is set when an item
// is added and afterwards changes only through StockPanel, so every change
// is in the item's history. Names are suggested on the donations page.
export default function DonationItemTypesAdmin() {
  const { isAdmin } = useAdmin();
  const { confirm, notify } = useDialog();
  const { data, error, reload } = useLoad('/admin/donation-item-types', []);
  const [form, setForm] = useState(null);
  const [stockItem, setStockItem] = useState(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const enriched = useMemo(() => data.map((t) => ({ ...t, ex: expiryStatus(t.expiry_date) })), [data]);
  const counts = useMemo(() => ({
    all: enriched.length,
    quantity: enriched.reduce((s, t) => s + (Number(t.quantity) || 0), 0),
    expiring: enriched.filter((t) => t.ex.key === 'expiring').length,
    expired: enriched.filter((t) => t.ex.key === 'expired').length,
  }), [enriched]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((t) => {
      if (filter === 'expired' && t.ex.key !== 'expired') return false;
      if (filter === 'expiring' && t.ex.key !== 'expiring') return false;
      if (!q) return true;
      return String(t.name || '').toLowerCase().includes(q);
    });
  }, [enriched, filter, search]);

  async function save(e) {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      if (form.id) await api(`/admin/donation-item-types/${form.id}`, { method: 'PUT', body: form });
      else await api('/admin/donation-item-types', { method: 'POST', body: form });
      setForm(null);
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(t) {
    if (!(await confirm(`حذف صنف "${t.name}" وسجلّ كميته؟ لن يتأثر ما سُجِّل مسبقاً من تبرعات.`, { danger: true }))) return;
    await api(`/admin/donation-item-types/${t.id}`, { method: 'DELETE' }).catch((err) => notify(err.message));
    reload();
  }

  return (
    <>
      <AdminHead
        kicker="الخدمات المجتمعية"
        title="مخزون الخدمات العينية"
        subtitle="المواد المتوفرة للتبرع (دواء، حفاضات أطفال، حليب أطفال...) بصورتها وكميتها. تُعدَّل الكمية يدوياً ويُحفظ كل تعديل في سجلّها."
        actions={(
          <button type="button" className="btn primary" onClick={() => { setStockItem(null); setFormError(''); setForm(EMPTY); }}><Plus size={16} aria-hidden="true" /> صنف جديد</button>
        )}
      />

      <StatTiles items={[
        { label: 'عدد الأصناف', value: counts.all, tone: 'brand' },
        { label: 'إجمالي الكميات', value: counts.quantity, tone: 'gold' },
        { label: 'قريبة الانتهاء', value: counts.expiring, sub: 'خلال 30 يوماً', tone: 'warn' },
        { label: 'منتهية الصلاحية', value: counts.expired, sub: 'تحتاج إزالة', tone: 'danger' },
      ]} />

      {error && <p className="error">{error}</p>}

      {stockItem && !form && (
        <StockPanel key={stockItem.id} item={stockItem} onClose={() => setStockItem(null)} onChanged={reload} />
      )}

      {form && (
        <form className="drawer-form" onSubmit={save}>
          <FormSection icon={Gift} title={form.id ? 'تعديل صنف' : 'صنف جديد'} help="الصورة وتاريخ الانتهاء اختياريان.">
            <div className="field-row">
              <label className="field"><span>الاسم</span>
                <input required maxLength={100} value={form.name} onChange={(e) => set({ name: e.target.value })} />
              </label>
              {form.id ? (
                <div className="field"><span>الكمية</span>
                  <p className="stock-now"><strong className="qty">{form.quantity}</strong>
                    <button type="button" className="link" onClick={() => { setStockItem(form); setForm(null); }}>تعديل الكمية وسجلّها</button>
                  </p>
                </div>
              ) : (
                <label className="field"><span>الكمية الأولية</span>
                  <input type="number" min="0" value={form.quantity} onChange={(e) => set({ quantity: e.target.value === '' ? '' : Number(e.target.value) })} />
                  <small className="field-help">تُسجَّل في سجلّ الكمية.</small>
                </label>
              )}
            </div>
            <div className="field-row">
              <label className="field"><span>تاريخ انتهاء الصلاحية</span>
                <input type="date" value={form.expiry_date || ''} onChange={(e) => set({ expiry_date: e.target.value })} />
                <small className="field-help">اتركه فارغاً إن كانت المادة لا تنتهي.</small>
              </label>
              <label className="field"><span>الترتيب</span>
                <input type="number" value={form.sort_order} onChange={(e) => set({ sort_order: e.target.value === '' ? '' : Number(e.target.value) })} />
              </label>
            </div>
            <ImageInput label="صورة الصنف" value={form.image_url || ''} onChange={(url) => set({ image_url: url })} />
            <label className="check"><input type="checkbox" checked={!!form.active} onChange={(e) => set({ active: e.target.checked })} /> يظهر ضمن اقتراحات الأصناف</label>
            {formError && <p className="error" role="alert">{formError}</p>}
          </FormSection>
          <SaveBar>
            <button type="button" className="btn" onClick={() => setForm(null)}><X size={15} aria-hidden="true" /> إلغاء</button>
            <button className="btn primary" disabled={busy}><Check size={15} aria-hidden="true" /> {busy ? 'جارٍ الحفظ…' : 'حفظ الصنف'}</button>
          </SaveBar>
        </form>
      )}

      <FilterBar search={search} onSearch={setSearch} placeholder="ابحث بالاسم">
        <ChipFilter
          label="حالة الصلاحية"
          value={filter}
          onChange={setFilter}
          options={[
            ['all', 'الكل', counts.all],
            ['expiring', 'قريبة الانتهاء', counts.expiring],
            ['expired', 'منتهية', counts.expired],
          ]}
        />
      </FilterBar>

      {data.length === 0 && <EmptyPanel icon={Gift} title="لا أصناف بعد" text="أضف أول صنف من الزر أعلاه." />}
      {data.length > 0 && rows.length === 0 && <EmptyPanel title="لا نتائج مطابقة" text="جرّب كلمة بحث أخرى، أو غيّر تصفية الصلاحية." />}

      {rows.length > 0 && (
        <div className="table-wrap admin-table">
          <table>
            <thead><tr><th>الصورة</th><th>الاسم</th><th>الكمية</th><th>الصلاحية</th><th>ظاهر</th><th aria-label="إجراءات"></th></tr></thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className={`row-${t.ex.key}`}>
                  <td><Thumb src={t.image_url} alt={t.name} /></td>
                  <td><strong>{t.name}</strong></td>
                  <td>
                    <button type="button" className="qty-btn" onClick={() => { setForm(null); setStockItem(t); }} title="تعديل الكمية وعرض سجلّها">
                      <span className={`qty ${Number(t.quantity) <= 0 ? 'is-zero' : ''}`}>{t.quantity}</span>
                    </button>
                  </td>
                  <td>
                    <span className={`status ${t.ex.cls}`}>
                      {t.ex.key === 'expired' && <AlertTriangle size={12} aria-hidden="true" />}
                      {t.ex.label}
                    </span>
                    {t.expiry_date && <small className="cell-date">{formatDate(t.expiry_date)}</small>}
                  </td>
                  <td>{t.active ? 'نعم' : 'لا'}</td>
                  <td className="row-actions-icons">
                    <IconButton icon={History} label="الكمية وسجلّها" tone="brand" onClick={() => { setForm(null); setStockItem(t); }} />
                    <IconButton icon={Pencil} label="تعديل الصنف" onClick={() => { setStockItem(null); setFormError(''); setForm({ ...t, active: !!t.active, expiry_date: t.expiry_date ? String(t.expiry_date).slice(0, 10) : '' }); }} />
                    {isAdmin && <IconButton icon={Trash2} label="حذف الصنف" tone="danger" onClick={() => remove(t)} />}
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
