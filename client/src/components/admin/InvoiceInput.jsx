import { useState } from 'react';
import { FileText, Paperclip, ExternalLink } from 'lucide-react';
import { uploadDocument } from '../../lib/api.js';

export const isPdf = (url) => /\.pdf$/i.test(url || '');

// Attach one invoice or receipt: a PDF, or a photo taken with the phone's
// camera. `value` is the stored URL, `onChange(url)` updates it.
export default function InvoiceInput({ label = 'الفاتورة / الإيصال', value, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { setError('حجم الملف أكبر من 15 ميغابايت'); return; }
    setBusy(true);
    setError('');
    try {
      onChange(await uploadDocument(file));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="field invoice-input">
      <span>{label}</span>
      <div className="invoice-row">
        {value ? (
          <a className="invoice-preview" href={value} target="_blank" rel="noreferrer" title="فتح المرفق">
            {isPdf(value) ? <span className="invoice-pdf"><FileText size={26} aria-hidden="true" />PDF</span> : <img src={value} alt="الفاتورة المرفقة" />}
          </a>
        ) : (
          <div className="invoice-empty"><Paperclip size={20} aria-hidden="true" /> لا مرفق</div>
        )}
        <div className="invoice-actions">
          <label className={`btn${busy ? ' is-busy' : ''}`}>
            <Paperclip size={15} aria-hidden="true" /> {busy ? 'جارٍ الرفع…' : value ? 'استبدال المرفق' : 'إرفاق فاتورة'}
            <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={pick} disabled={busy} hidden />
          </label>
          {value && (
            <>
              <a className="link" href={value} target="_blank" rel="noreferrer"><ExternalLink size={13} aria-hidden="true" /> فتح</a>
              <button type="button" className="link danger" onClick={() => onChange('')} disabled={busy}>إزالة</button>
            </>
          )}
          <small className="field-help">PDF أو صورة (حتى 15 ميغابايت).</small>
          {error && <small className="error" role="alert">{error}</small>}
        </div>
      </div>
    </div>
  );
}
