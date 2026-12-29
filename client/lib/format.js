const COLORS = ['#009cd9', '#387ba7', '#068cc6', '#497294', '#0a9ddf', '#247caa'];

export const initials = (name = '') =>
  /^C\d+E\d+$/.test(name) ? name.slice(name.indexOf('E')) : name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');

export const avatarColor = (key) => COLORS[Math.abs(Number(key)) % COLORS.length];

export const clockTime = (value) =>
  new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

const DAY = 86_400_000;

// When a chat was last used: the time today, the day in the week before, and the date for anything older.
export function shortTime(value) {
  const date = new Date(value);
  const midnight = new Date().setHours(0, 0, 0, 0);
  if (date >= midnight) return clockTime(value);
  return date.toLocaleDateString([], date >= midnight - 6 * DAY ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
}
