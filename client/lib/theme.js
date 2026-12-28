// The look that was chosen in this browser, "light" or "dark". Without one, the app follows the computer.
export const THEME_KEY = 'office-theme';

// Runs in the page's head, before anything is painted, so the app never flashes in the wrong look.
export const THEME_SCRIPT = `try{const t=localStorage.getItem('${THEME_KEY}');if(t)document.documentElement.dataset.theme=t}catch{}`;
