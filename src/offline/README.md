# Guía Técnica: Backend Offline-First, Sincronización y Mapas (`dev-gabriel`)

Este módulo implementa la persistencia local con **IndexedDB (Dexie.js)**, cola de sincronización **Outbox Pattern (`sync_queue`)**, servicios conectados a **Supabase**, los **5 Hooks oficiales** y el componente **`<OfflineMap/>`** con Leaflet.

---

## 1. Instalación de Dependencias

Para evitar conflictos de `peerDependencies` entre `vite-plugin-pwa` (`@babel/core@7`) y `@vitejs/plugin-react` (`@babel/core@8`), instala siempre usando `--legacy-peer-deps` y asegúrate de mantener `"type": "module"` en `package.json`:

```bash
# 1. Instalar dependencias base del repositorio
npm install --legacy-peer-deps

# 2. Instalar librerías de Backend, Offline-First, Mapas y Pruebas
npm install @supabase/supabase-js dexie dexie-react-hooks leaflet --legacy-peer-deps
npm install -D @types/leaflet vite-plugin-pwa vitest@2 fake-indexeddb --legacy-peer-deps
```

---

## 2. Variables de Entorno (`.env`) y Modo Respaldo Offline

Por seguridad, `.env` está en `.gitignore` y no viaja por Git. Si acabas de clonar el repositorio, copia `.env.example` como `.env` en la raíz del proyecto y completa las llaves entregadas por Base de Datos:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-clave-anon-publica
```

**Comportamiento sin `.env` o con valores de ejemplo (Respaldo Offline):**
Si `.env` aún no existe en el entorno local, conserva valores placeholder de `.env.example` o se están ejecutando pruebas automatizadas, `src/services/supabaseClient.ts` inicializa el cliente con una URL de respaldo (`[https://offline-placeholder.supabase.co](https://offline-placeholder.supabase.co)`) y muestra una advertencia controlada en consola:
> `VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY ausentes o con valor placeholder en .env (usando modo offline local)`

Esto es **esperado y seguro**: permite operar y probar toda la capa IndexedDB sin internet ni credenciales reales, y en cuanto se coloquen las llaves válidas en `.env` la aplicación sincronizará automáticamente con Supabase.

---

## 3. Verificación de Tipos y Pruebas Unitarias

Antes de subir cambios o abrir un Pull Request hacia `develop`, valida la compilación y la suite de pruebas en memoria:

```bash
# Validar compilación TypeScript (debe terminar sin mensajes de error)
npx tsc --noEmit

# Ejecutar pruebas unitarias de lógica offline (6 pruebas en src/offline/__tests__/offlineBackend.test.ts)
npx vitest run
```

Cobertura validada automáticamente:
* Cálculo y validación de mayoría de edad (`+18`).
* Bloqueo de menores de 18 años para registrar albergues o certificarse como brigadistas.
* Exigencia de declaración jurada de propiedad/autorización y encolado transaccional en `sync_queue`.
* Control de cupos en `check-in` / `check-out` con cambio automático de estado (`open` ↔ `full`).
* Validación de alertas ligeras (`<= 140` caracteres y `< 2 KB`).
* Certificación de brigadistas (`>= 80%`) y ciclo completo de misiones (`accepted` → `resolved`).

---

## 4. Contrato de Integración para Frontend (`dev-marlon`)

Las vistas y componentes deben consumir **únicamente** los 5 hooks oficiales y el mapa, sin consultar `supabase` ni `dexieDb` directamente:

* `useOfflineStatus()` (`src/hooks/useOfflineStatus.ts`): `{ isOnline, pendingSyncCount, lastSyncAt, forceSyncNow }`
* `useAuth()` (`src/hooks/useAuth.ts`): `{ user, capabilities, loading, signInWithGoogle, completeOnboarding, signOut }`
* `useShelters()` (`src/hooks/useShelters.ts`): `{ shelters, myShelter, myActiveStay, registerShelter, updateOccupiedSpots, checkInToShelter, checkOutFromShelter }`
* `useAlerts()` (`src/hooks/useAlerts.ts`): `{ alerts, missions, createAlert, submitBrigadierCertification, acceptMission, updateMissionProgress }`
* `useAdmin()` (`src/hooks/useAdmin.ts`): `{ auditLogs, riskZones, publishOfficialAlert, verifyOrSuspendShelter }`
* `<OfflineMap/>` (`src/map/OfflineMap.tsx`): Props `{ shelters, alerts, riskZones, userLocation, onSelectPin }`