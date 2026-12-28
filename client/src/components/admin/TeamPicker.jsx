import { Check } from 'lucide-react';
import { teamsFrom, teamsOf, joinTeams } from '../../lib/teams.js';

// Pick one or more field teams. The value is the stored text (one team per
// line). Teams since removed from Settings stay listed while selected.
export default function TeamPicker({ settings, value, onChange, label = 'الفرق' }) {
  const selected = teamsOf(value);
  const all = [...new Set([...teamsFrom(settings), ...selected])];
  const toggle = (team) => {
    const on = selected.includes(team);
    // Kept in the Settings order, whatever order they were clicked in.
    onChange(joinTeams(all.filter((t) => (t === team ? !on : selected.includes(t)))));
  };
  return (
    <div className="field field-wide" role="group" aria-label={label}>
      <span>{label}{selected.length > 1 ? ` (${selected.length})` : ''}</span>
      {all.length ? (
        <div className="team-picker">
          {all.map((t) => (
            <button key={t} type="button" role="checkbox" aria-checked={selected.includes(t)} className={selected.includes(t) ? 'on' : ''} onClick={() => toggle(t)}>
              <i aria-hidden="true">{selected.includes(t) && <Check size={13} />}</i>{t}
            </button>
          ))}
        </div>
      ) : <small className="field-help">لا توجد فرق. أضفها من الإعدادات.</small>}
      {all.length > 0 && <small className="field-help">يمكن اختيار أكثر من فريق</small>}
    </div>
  );
}
