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
