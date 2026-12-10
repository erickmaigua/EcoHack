import { db } from './dexieDb';
import { supabase } from '../services/supabaseClient';

let isSyncing = false;

export async function processSyncQueue(): Promise<void> {
  if (isSyncing || !navigator.onLine) return;

  isSyncing = true;
  try {
    const pendingItems = await db.sync_queue.orderBy('created_at').toArray();

    for (const item of pendingItems) {
      try {
        if (item.operation === 'upsert') {
          const { error } = await supabase
            .from(item.table)
            .upsert(item.payload, { onConflict: 'id' });

          if (error) throw error;
        } else if (item.operation === 'update') {
          const { error } = await supabase
            .from(item.table)
            .update(item.payload)
            .eq('id', item.record_id);

          if (error) throw error;
        } else if (item.operation === 'delete') {
          const { error } = await supabase
            .from(item.table)
            .delete()
            .eq('id', item.record_id);

          if (error) throw error;
        }

        await db.sync_queue.delete(item.id);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error de sincronización';
        await db.sync_queue.update(item.id, {
          retries: item.retries + 1,
          last_error: message,
        });
        if (!navigator.onLine) break;
      }
    }

    await db.app_meta.put({
      key: 'last_sync_at',
      value: new Date().toISOString(),
    });
  } finally {
    isSyncing = false;
  }
}

export async function pullRemoteSnapshot(): Promise<void> {
  if (!navigator.onLine) return;

  const [sheltersRes, servicesRes, alertsRes, missionsRes, zonesRes] = await Promise.all([
    supabase.from('shelters').select('*'),
    supabase.from('shelter_services').select('*'),
    supabase.from('alerts').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('brigadier_missions').select('*'),
    supabase.from('risk_zones').select('*'),
  ]);

  await db.transaction(
    'rw',
    [db.shelters, db.shelter_services, db.alerts, db.brigadier_missions, db.risk_zones],
    async () => {
      if (sheltersRes.data) await db.shelters.bulkPut(sheltersRes.data);
      if (servicesRes.data) await db.shelter_services.bulkPut(servicesRes.data);
      if (alertsRes.data) await db.alerts.bulkPut(alertsRes.data);
      if (missionsRes.data) await db.brigadier_missions.bulkPut(missionsRes.data);
      if (zonesRes.data) await db.risk_zones.bulkPut(zonesRes.data);
    }
  );

  await db.app_meta.put({
    key: 'last_sync_at',
    value: new Date().toISOString(),
  });
}