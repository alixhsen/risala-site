// The association's field teams, kept in Settings ("teams", a JSON list).
// Until Settings are saved with a list of their own, the two current teams
// are used.
export const DEFAULT_TEAMS = ['فريق الاسعاف 160', 'فريق الاسعاف 456'];

export function teamsFrom(settings) {
  if (!settings || settings.teams === undefined) return DEFAULT_TEAMS;
  try {
    const list = JSON.parse(settings.teams || '[]');
    return Array.isArray(list) ? list.map((t) => String(t).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}
