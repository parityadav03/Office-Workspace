import { useContext, useEffect, useState } from 'react';
import { DemoMemberContext, requestFile } from './api';

// The content of a shared file and an address to show it at, for as long as it is on screen. No file loads nothing.
export function useFile(chatId, file) {
  const me = useContext(DemoMemberContext);
  const { id, type } = file ?? {};
  const [result, setResult] = useState({});

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    let url;
    requestFile(me, `/conversations/${chatId}/files/${id}`, { signal: controller.signal })
      .then((content) => {
        if (controller.signal.aborted) return;
        // It arrives as plain data. The server has looked at the content to tell its type.
        const blob = content.slice(0, content.size, type);
        url = URL.createObjectURL(blob);
        setResult({ id, blob, url });
      })
      .catch((err) => { if (!controller.signal.aborted) setResult({ id, error: err.message }); });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [me, chatId, id, type]);

  return id && result.id === id ? result : {};
}
