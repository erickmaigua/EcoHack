import { processSyncQueue, pullRemoteSnapshot } from './syncQueue';

export function startNetworkSyncListener(onStatusChange?: (online: boolean) => void): () => void {
  const handleOnline = async () => {
    onStatusChange?.(true);
    await processSyncQueue();
    await pullRemoteSnapshot();
  };

  const handleOffline = () => {
    onStatusChange?.(false);
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  if (navigator.onLine) {
    void handleOnline();
  }

  const intervalId = window.setInterval(() => {
    if (navigator.onLine) {
      void processSyncQueue();
    }
  }, 30_000);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    window.clearInterval(intervalId);
  };
}