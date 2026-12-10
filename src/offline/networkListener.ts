import { supabase } from '../services/supabaseClient';
import { db as dexieDb } from './dexieDb';
import { processSyncQueue } from './syncQueue';

/**
 * Descarga datos desde Supabase hacia IndexedDB respetando las políticas RLS:
 * - risk_zones: pública (anon y authenticated)
 * - shelters, alerts, users, audit_logs y demás tablas: solo con sesión activa (authenticated)
 */
export async function pullRemoteData(): Promise<void> {
  if (!navigator.onLine) return;

  // 1. Tablas públicas (disponibles incluso antes del login)
  const { data: riskZones, error: zonesError } = await supabase
    .from('risk_zones')
    .select('*');

  if (!zonesError && riskZones) {
    await dexieDb.risk_zones.bulkPut(riskZones);
  }

  // 2. Verificar si existe sesión activa antes de consultar tablas protegidas
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return;
  }

  // 3. Tablas protegidas (rol authenticated; RLS filtra según permisos del usuario)
  const [sheltersRes, servicesRes, alertsRes, missionsRes, usersRes, auditLogsRes] =
    await Promise.all([
      supabase.from('shelters').select('*'),
      supabase.from('shelter_services').select('*'),
      supabase.from('alerts').select('*').neq('status', 'resolved'),
      supabase.from('brigadier_missions').select('*'),
      supabase.from('users').select('*'),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200),
    ]);

  if (!sheltersRes.error && sheltersRes.data) {
    await dexieDb.shelters.bulkPut(sheltersRes.data);
  }
  if (!servicesRes.error && servicesRes.data) {
    await dexieDb.shelter_services.bulkPut(servicesRes.data);
  }
  if (!alertsRes.error && alertsRes.data) {
    await dexieDb.alerts.bulkPut(alertsRes.data);
  }
  if (!missionsRes.error && missionsRes.data) {
    await dexieDb.brigadier_missions.bulkPut(missionsRes.data);
  }
  if (!usersRes.error && usersRes.data) {
    await dexieDb.users.bulkPut(usersRes.data);
  }
  if (!auditLogsRes.error && auditLogsRes.data) {
    await dexieDb.audit_logs.bulkPut(auditLogsRes.data);
  }
}

/**
 * Ejecuta el ciclo completo: sube cambios pendientes en sync_queue (si hay sesión)
 * y actualiza la caché local en IndexedDB.
 */
export async function syncAll(): Promise<void> {
  if (!navigator.onLine) return;

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session) {
    await processSyncQueue();
  }

  await pullRemoteData();
}

/**
 * Escucha cambios de conectividad (online/offline) y de sesión de Supabase.
 * Compatible con el hook useOfflineStatus.
 */
export function startNetworkSyncListener(
  onConnectivityChange?: (online: boolean) => void
): () => void {
  const handleOnline = async () => {
    onConnectivityChange?.(true);
    await syncAll();
  };

  const handleOffline = () => {
    onConnectivityChange?.(false);
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange(async (event) => {
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
      await syncAll();
    }
  });

  // Sincronización inicial al montar el hook
  void syncAll();

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    subscription.unsubscribe();
  };
}