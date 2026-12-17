import { useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, RefreshCw, History, Check, X } from 'lucide-react';
import { useLoad } from '../../App.jsx';
import { api, formatDate } from '../../lib/api.js';
import { FormSection, SaveBar } from './AdminPage.jsx';

const MODES = [
  ['add', 'إضافة إلى المخزون', ArrowUpCircle],
  ['remove', 'سحب من المخزون', ArrowDownCircle],
  ['set', 'تعيين الكمية (بعد الجرد)', RefreshCw],
];
const REASONS = {
  add: ['استلام تبرّع', 'شراء', 'تصحيح خطأ'],
  remove: ['توزيع', 'تالف', 'منتهي الصلاحية', 'تصحيح خطأ'],
  set: ['جرد دوري', 'تصحيح خطأ'],
};

// Manual quantity change for one donation item, with its change history.
export default function StockPanel({ item, onClose, onChanged }) {
  const history = useLoad(`/admin/donation-item-types/${item.id}/history`, []);
  const [mode, setMode] = useState('add');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [quantity, setQuantity] = useState(Number(item.quantity) || 0);

  const n = Number(amount);
  const valid = amount !== '' && Number.isInteger(n) && n >= 0 && (mode === 'set' || n > 0);
  const after = !valid ? null : mode === 'add' ? quantity + n : mode === 'remove' ? quantity - n : n;

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const res = await api(`/admin/donation-item-types/${item.id}/adjust`, { method: 'POST', body: { mode, amount: n, reason } });
      setQuantity(res.quantity);
      setAmount('');
      setReason('');
      history.reload();
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="drawer-form" onSubmit={submit}>
      <FormSection icon={History} title="الكمية وسجلّها" help="كل تعديل على الكمية يُسجَّل مع سببه واسم من قام به.">
        <p className="stock-now"><bdi className="stock-name">{item.name}</bdi> · الكمية الحالية: <strong className={`qty ${quantity <= 0 ? 'is-zero' : ''}`}>{quantity}</strong></p>
        <div className="stock-modes" role="radiogroup" aria-label="نوع التعديل">
          {MODES.map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={mode === key}
              className={`stock-mode${mode === key ? ' on' : ''}`}
              onClick={() => { setMode(key); setReason(''); }}
            >
              <Icon size={16} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        <div className="field-row">
          <label className="field"><span>{mode === 'set' ? 'الكمية الجديدة' : 'الكمية'}</span>
            <input required type="number" min={mode === 'set' ? 0 : 1} value={amount} onChange={(e) => setAmount(e.target.value)} />
            {after !== null && (
              <small className={`field-help${after < 0 ? ' error' : ''}`}>
                {after < 0 ? `المتوفر ${quantity} فقط` : `بعد التعديل: ${after}`}
              </small>
            )}
          </label>
          <label className="field"><span>السبب</span>
            <input required maxLength={300} list={`stock-reasons-${mode}`} placeholder="مثال: استلام تبرّع" value={reason} onChange={(e) => setReason(e.target.value)} />
            <datalist id={`stock-reasons-${mode}`}>{REASONS[mode].map((r) => <option key={r} value={r} />)}</datalist>
          </label>
        </div>
      </FormSection>
      <SaveBar error={error}>
        <button type="button" className="btn" onClick={onClose}><X size={15} aria-hidden="true" /> إغلاق</button>
        <button className="btn primary" disabled={busy || !valid || after < 0}><Check size={15} aria-hidden="true" /> {busy ? 'جارٍ الحفظ…' : 'حفظ التعديل'}</button>
      </SaveBar>

      <section className="stock-history" aria-label="سجلّ الكمية">
        <h3>سجلّ الكمية</h3>
        {history.error && <p className="error">{history.error}</p>}
        {!history.loading && !history.error && history.data.length === 0 && <p className="muted">لا تعديلات مسجّلة بعد.</p>}
        {history.data.length > 0 && (
          <div className="table-wrap admin-table">
            <table>
              <thead><tr><th>التاريخ</th><th>التغيير</th><th>الكمية بعده</th><th>السبب</th><th>بواسطة</th></tr></thead>
              <tbody>
                {history.data.map((h) => (
                  <tr key={h.id}>
                    <td>{formatDate(h.created_at)}</td>
                    <td><span className={`stock-change ${h.change > 0 ? 'up' : 'down'}`} dir="ltr">{h.change > 0 ? `+${h.change}` : h.change}</span></td>
                    <td>{h.quantity_after}</td>
                    <td>{h.reason || '—'}</td>
                    <td>{h.created_by_name || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </form>
  );
}
