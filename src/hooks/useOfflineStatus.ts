import { useEffect, useState, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../offline/dexieDb';
import { processSyncQueue, pullRemoteSnapshot } from '../offline/syncQueue';
import { startNetworkSyncListener } from '../offline/networkListener';

export function useOfflineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);

  const pendingSyncCount = useLiveQuery(
    async (): Promise<number> => db.sync_queue.count(),
    [],
    0
  );
  const lastSyncMeta = useLiveQuery(() => db.app_meta.get('last_sync_at'), []);

  useEffect(() => {
    return startNetworkSyncListener((online) => setIsOnline(online));
  }, []);

  const forceSyncNow = useCallback(async () => {
    if (!navigator.onLine) return;
    await processSyncQueue();
    await pullRemoteSnapshot();
  }, []);

  return {
    isOnline,
    pendingSyncCount,
    lastSyncAt: lastSyncMeta?.value ?? null,
    forceSyncNow,
  };
}