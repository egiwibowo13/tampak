import { useSyncExternalStore } from 'react';

function listen(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/** What the browser reports. `true` does not promise that the server can be reached. */
export const useOnline = () => useSyncExternalStore(listen, () => navigator.onLine);
