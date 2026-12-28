'use client';

import { useLayoutEffect } from 'react';
import { THEME_KEY } from '@/lib/theme';
import NavIcon from './NavIcon';

const LABEL = 'Switch between light and dark';

function applySaved() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved) document.documentElement.dataset.theme = saved;
}

// Which icon can be seen is up to the styles, because the server doesn't know the look.
export default function ThemeToggle() {
  useLayoutEffect(() => {
    applySaved(); // In development React removes what the script in the head has set.
    window.addEventListener('storage', applySaved); // Chosen in another tab
    return () => window.removeEventListener('storage', applySaved);
  }, []);

  function toggle() {
    const { dataset } = document.documentElement;
    const dark = dataset.theme ? dataset.theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    localStorage.setItem(THEME_KEY, dark ? 'light' : 'dark');
    applySaved();
  }

  return (
    <button type="button" className="theme-toggle" title={LABEL} aria-label={LABEL} onClick={toggle}>
      <NavIcon name="moon" />
      <NavIcon name="sun" />
    </button>
  );
}
