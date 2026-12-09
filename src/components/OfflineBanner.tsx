import { RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { useOfflineStatus } from '../hooks/useOfflineStatus'
import { timeAgo } from './labels'

/** Estado de red siempre visible dentro de la cabecera de cada pantalla. */
export default function OfflineBanner() {
  const { isOnline, pendingSyncCount, lastSyncAt, forceSyncNow } = useOfflineStatus()
  const [syncing, setSyncing] = useState(false)

  const sync = async () => {
    setSyncing(true)
    try {
      await forceSyncNow()
    } catch {
      /* sigue sin red: la cola espera */
    } finally {
      setSyncing(false)
    }
  }

  const pill = 'inline-flex items-center gap-1.5 rounded-full bg-cabecera-pildora px-3 py-1 text-[13px]'
  const guardados = `${pendingSyncCount} ${pendingSyncCount === 1 ? 'cambio guardado' : 'cambios guardados'}`

  return (
    <div role="status" aria-live="polite" className="flex flex-wrap items-center gap-2">
      {!isOnline ? (
        <span className={`${pill} text-aviso-tinta`}>
          <WifiOff size={15} aria-hidden />
          {pendingSyncCount > 0 ? `Sin señal, ${guardados} en el teléfono` : 'Sin señal, todo funciona igual'}
        </span>
      ) : syncing || pendingSyncCount > 0 ? (
        <span className={`${pill} text-[#B9D9F0]`}>
          <RefreshCw size={15} className="animate-spin" aria-hidden />
          Subiendo {guardados}
        </span>
      ) : (
        <button type="button" onClick={sync} className={`${pill} text-on-cabecera/85 hover:text-on-cabecera`}>
          <Wifi size={15} aria-hidden />
          {lastSyncAt ? `Sincronizado ${timeAgo(lastSyncAt)}` : 'En línea'}
        </button>
      )}
    </div>
  )
}
