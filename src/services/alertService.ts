import { db, enqueueSync } from '../offline/dexieDb';
import { processSyncQueue } from '../offline/syncQueue';
import type { Alert, AlertOriginType, CreateAlertInput } from '../types/domain';

export async function createAlertOfflineFirst(
  userId: string,
  input: CreateAlertInput,
  originType: AlertOriginType = 'community'
): Promise<Alert> {
  const trimmedMsg = input.message.trim();
  if (!trimmedMsg || trimmedMsg.length > 140) {
    throw new Error('El mensaje de alerta debe tener entre 1 y 140 caracteres.');
  }

  const alert: Alert = {
    id: crypto.randomUUID(),
    user_id: userId,
    origin_type: originType,
    category: input.category,
    severity: input.severity,
    message: trimmedMsg,
    lat: input.lat,
    lng: input.lng,
    status: 'pending',
    created_at: new Date().toISOString(),
  };

  const byteSize = new TextEncoder().encode(JSON.stringify(alert)).length;
  if (byteSize > 2048) {
    throw new Error('El paquete de alerta excede el límite de 2 KB.');
  }

  await db.alerts.put(alert);
  await enqueueSync('alerts', 'upsert', alert.id, {
    ...alert,
    geom: `POINT(${alert.lng} ${alert.lat})`,
  });

  void processSyncQueue();
  return alert;
}