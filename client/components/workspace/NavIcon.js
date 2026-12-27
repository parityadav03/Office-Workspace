const paths = {
  next: 'M9 6l6 6-6 6',
  menu: 'M3 5h18M3 12h18M3 19h18',
  close: 'M5 5l14 14M19 5L5 19',
  plus: 'M12 4v16M4 12h16',
  direct: 'M21 11a9 8 0 0 1-9 8 10 10 0 0 1-4-.8L3 20l1.4-4.5A9 8 0 1 1 21 11ZM8 11h.1M12 11h.1M16 11h.1',
  groups: 'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M16 4a4 4 0 0 1 0 8M18 14a5 5 0 0 1 4 5v1',
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM5 21v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1',
  home: 'M3 10l9-7 9 7v10h-6v-7H9v7H3Z',
  folder: 'M3 5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
};

export default function NavIcon({ name }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
