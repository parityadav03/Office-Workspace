import '@fontsource-variable/inter';
import './globals.css';
import WorkspaceShell from '@/components/workspace/WorkspaceShell';
import { THEME_SCRIPT } from '@/lib/theme';

export const metadata = { title: 'Office OS | Messages' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body><WorkspaceShell>{children}</WorkspaceShell></body>
    </html>
  );
}
