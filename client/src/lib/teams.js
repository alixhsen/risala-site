// The association's field teams, kept in Settings ("teams", a JSON list).
// Until Settings are saved with a list of their own, these are used.
export const DEFAULT_TEAMS = ['فريق الاسعاف 160', 'فريق الاسعاف 456', 'فريق الاسعاف 1440'];

export function teamsFrom(settings) {
  if (!settings || settings.teams === undefined) return DEFAULT_TEAMS;
  try {
    const list = JSON.parse(settings.teams || '[]');
    return Array.isArray(list) ? list.map((t) => String(t).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

// A post can have several teams: they are stored as text, one per line, so a
// post saved with a single team reads the same as before.
export const teamsOf = (value) => [...new Set(String(value || '').split('\n').map((t) => t.trim()).filter(Boolean))];
export const joinTeams = (list) => list.join('\n');

// The teams as one line for the images. Numbered teams share their name:
// «فريق الاسعاف 160», «فريقا الاسعاف 160 و456», «فرق الاسعاف 160 و456 و1440».
function numbered(list) {
  const parts = list.map((t) => t.match(/^فريق\s+(.*\S)\s+(\d+)$/));
  if (list.length < 2 || !parts.every((p) => p && p[1] === parts[0][1])) return null;
  return { name: `${list.length === 2 ? 'فريقا' : 'فرق'} ${parts[0][1]}`, numbers: parts.map((p) => p[2]).join(' و') };
}
export function teamsLabel(value) {
  const list = teamsOf(value), n = numbered(list);
  return n ? `${n.name} ${n.numbers}` : list.join(' و');
}
export const teamsWord = (value) => (teamsOf(value).length > 1 ? 'الفرق' : 'الفريق');
// [label, value] for small tiles, where the full line would not fit:
// «فرق الاسعاف» over «160 و456 و1440».
export function teamsTile(value) {
  const n = numbered(teamsOf(value));
  return n ? [n.name, n.numbers] : [teamsWord(value), teamsLabel(value)];
}
