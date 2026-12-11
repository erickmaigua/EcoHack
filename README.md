# Idirion

Idirion es una aplicación web progresiva (PWA) para apoyar la preparación y coordinación comunitaria ante emergencias en Ecuador. Incluye consulta de albergues, reportes SOS, alertas, brigadas y zonas de riesgo.

## Estado del proyecto

El trabajo integrado y las revisiones del equipo se realizan en la rama `pruebas`. Los cambios deben enviarse mediante Pull Request hacia `pruebas`; `main` se mantiene separada y no debe recibir merges sin una decisión explícita del equipo.

La rama `pruebas` está conectada al proyecto de Vercel. Antes de dar por terminada una funcionalidad, revisa los checks y prueba el despliegue correspondiente. Un estado “Ready” confirma el despliegue, no reemplaza la prueba funcional en un dispositivo.

## Funciones disponibles

- Inicio de sesión con Google y registro de perfil.
- Perfiles con rol de ciudadano; las funciones de albergue y brigadista están limitadas a personas adultas.
- Consulta de albergues, disponibilidad y servicios; una persona anfitriona puede gestionar varios inmuebles y sus cupos.
- Reportes SOS mediante ubicación GPS o selección de un punto en el mapa.
- Mapa con albergues, alertas, zonas de riesgo y ubicación del dispositivo.
- Funciones de brigadista, capacitación, misiones y revisión administrativa.
- Persistencia local y sincronización para los flujos offline implementados.

## Mapa, datos y límites

La capa base del mapa utiliza OpenStreetMap y necesita conexión a internet para cargar las calles. Idirion no mantiene una caché persistente de sus teselas. La atribución visible en el mapa debe conservarse.

La capa de susceptibilidad a inundaciones proviene del MAG, “Mapa de Susceptibilidad a Inundaciones del Ecuador Continental, escala 1:25.000” (2024). El archivo incorporado contiene 182 zonas de Guayas, Los Ríos, Manabí y Santo Domingo de los Tsáchilas. La cobertura es parcial y las geometrías fueron procesadas y simplificadas: que un lugar no aparezca coloreado no significa que esté libre de riesgo.

- Fuente y metadatos: [MAG](https://balcon.mag.gob.ec/geonetwork/srv/spa/catalog.search#/metadata/ddfa46d8-a8ce-4a9f-8107-618047e8b29b)
- Licencia reportada en los metadatos: [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode)
- Archivo de zonas: `src/data/ecuador_zones.geojson`

`src/data/seed_data.json` contiene datos ficticios de demostración; no representa lugares, alertas ni zonas oficiales y no debe usarse para orientar una emergencia. El cuestionario de brigadistas está en `src/data/brigadier_quiz.json`.

## Tecnologías

- React, TypeScript y Vite
- Tailwind CSS
- Supabase (Auth, PostgreSQL, PostGIS y RLS)
- Dexie e IndexedDB para persistencia local
- Leaflet y GeoJSON
- vite-plugin-pwa

## Configuración local

Requisitos: Node.js 24 (la versión usada por el flujo de integración) y npm.

1. Clona el repositorio y cambia a la rama `pruebas`.
2. Instala dependencias:
   ```bash
   npm install --legacy-peer-deps
   ```
3. Copia `.env.example` a `.env.local` y completa los valores desde los proyectos de Supabase y Google Cloud:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (clave publicable del cliente)
   - `VITE_GOOGLE_CLIENT_ID` (Client ID web público; opcional para usar el flujo de redirección alternativo)
   - `VITE_MAPTILER_KEY` (opcional; habilita las vistas satelital y 3D. Agrégala también en Vercel para Preview y Production y limita la clave a los dominios de la app.)
4. Inicia el servidor local:
   ```bash
   npm run dev
   ```

No subas `.env.local`, claves privadas, tokens ni el Client Secret de Google. Las variables `VITE_*` se incorporan al cliente web; nunca guardes secretos en ellas.

## Comandos disponibles

```bash
npm test
npm run build
npm run preview
```

## Estructura principal

- `src/components/` y `src/pages/`: interfaz y pantallas.
- `src/hooks/`: integración de la interfaz con los servicios.
- `src/services/`: lógica de negocio y acceso a datos.
- `src/offline/`: persistencia y sincronización offline.
- `src/map/`: mapa, validación de coordenadas y capas geográficas.
- `src/data/`: GeoJSON, cuestionario y datos de demostración.
- `supabase/`: esquema, políticas, migraciones, pruebas y semillas SQL.

## Contribuciones y datos

- Integra los cambios primero en `pruebas` mediante Pull Request.
- No fusiones a `main` sin autorización explícita del equipo.
- No subas credenciales reales ni datos personales de pruebas.
- No presentes datos de demostración como información oficial.
- Mantén visible la atribución y los avisos de cobertura/licencia de los datos del MAG.


## Impacto comunitario (punto 4)

La migración `supabase/community_impact.sql` se aplica en Supabase **después** de `schema.sql` y `policies.sql`. Está preparada para repetirse de forma segura, pero se debe probar primero en un entorno de revisión. El sistema acredita puntos en un registro protegido de solo lectura para la app:

- Misión resuelta con novedad de campo: 50 puntos (severidad media) o 100 (alta).
- Albergue verificado y activo: 40 puntos.
- Familia atendida con ingreso, salida y confirmación del anfitrión sin incidentes: 40 puntos por estadía.

Para reducir el auto-reporte, no se puntúa una misión cuya alerta haya creado el mismo brigadista y un anfitrión no puede confirmar su propia estadía. Las alertas de otra persona siguen necesitando revisión operativa para descartar coordinación fraudulenta. Los albergues verificados y activos que ya existían antes de la migración no reciben puntos retroactivos.

La progresión visible propuesta se basa en evidencia: “Voluntario Activo” al certificar el rol brigadista, “Rescatista” al registrar una primera misión válida, “Anfitrión Destacado” al registrar un albergue o estadía que genere puntos y “Referente Comunitario Minga” al completar ambos recorridos. El equipo debe validar esta regla antes de presentarla como reconocimiento oficial. El certificado HTML se puede imprimir o guardar como PDF; su código tiene una página pública de verificación y emitirlo requiere consentimiento para mostrar nombre, nivel y puntaje. Los canjes con comercios aliados siguen pendientes de registrar aliados, beneficios y condiciones aprobadas; no se muestran premios ficticios. Los aportes anteriores a la migración no se acreditan retroactivamente.



La sección de Impacto comunitario conserva en este dispositivo una copia de solo lectura del puntaje, nivel, historial reciente y último certificado, e indica cuándo se sincronizó. La copia ayuda a consultar el progreso sin conexión, pero no acredita puntos: Supabase sigue siendo la fuente oficial. Las salidas hechas sin conexión aparecen para confirmar después de sincronizarse; para confirmar el resultado de una estadía sí se necesita conexión.
