import { Suspense } from 'react';
import Messages from '@/components/messages/Messages';

export default function MessagesPage() {
  return (
    <Suspense fallback={<p className="workspace-status" role="status">Loading messages…</p>}>
      <Messages />
    </Suspense>
  );
}
