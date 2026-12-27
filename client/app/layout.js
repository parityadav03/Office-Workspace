import '@fontsource-variable/inter';
import './globals.css';
import WorkspaceShell from '@/components/workspace/WorkspaceShell';

export const metadata = { title: 'Office OS | Messages' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body><WorkspaceShell>{children}</WorkspaceShell></body>
    </html>
  );
}
