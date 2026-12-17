import { DESIGNS } from '../lib/designs.js';

// The choice of visual style for generated images: the original "classic"
// look plus the designed templates in lib/designs.js.
const OPTIONS = [
  { key: 'classic', title: 'كلاسيكي', text: 'التصميم الأصلي بشريط ملوّن', swatch: ['#1a5130', '#e8e4d8'] },
  ...DESIGNS,
];

export default function DesignPicker({ value, onChange }) {
  return (
    <div className="gen-designs" role="radiogroup" aria-label="نمط التصميم">
      {OPTIONS.map(({ key, title, text, swatch }) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          className={`gen-design${value === key ? ' on' : ''}`}
          onClick={() => onChange(key)}
        >
          <span className="gen-design-swatch" style={{ '--a': swatch[0], '--b': swatch[1] }} aria-hidden="true" />
          <strong>{title}</strong>
          <span>{text}</span>
        </button>
      ))}
    </div>
  );
}
