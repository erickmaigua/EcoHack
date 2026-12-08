# EcoHack

PWA Offline-First para prevención y gestión comunitaria de riesgos naturales en Ecuador.

## Estado del repositorio

Cimientos iniciales del proyecto. Los datos de demostración están identificados como ficticios y no representan albergues, alertas ni zonas oficiales.

## Stack definido

- React + Vite + TypeScript
- Tailwind CSS y vite-plugin-pwa
- Dexie.js (IndexedDB) para operación offline
- Supabase + PostgreSQL + PostGIS + RLS
- Leaflet + GeoJSON

## Ramas de trabajo

- `main`: integración estable.
- `dev-marlon`: interfaz y experiencia de usuario.
- `dev-gabriel`: lógica, servicios, persistencia offline y mapas.
- `dev-dylan`: base de datos, autenticación y seguridad.

## Estructura

- `src/data/`: archivos maestros administrados por Maigua.
- `src/components/` y `src/pages/`: frontend de Marlon.
- `src/types/`, `src/offline/`, `src/services/`, `src/hooks/`, `src/map/`: backend cliente/offline de Gabriel.
- `supabase/`: SQL y políticas de Dylan.

## Configuración

Copia `.env.example` a `.env.local` y completa las variables desde el proyecto Supabase. Nunca subas credenciales reales.

Los polígonos oficiales de riesgo deben incorporarse desde una fuente institucional verificable antes de usarse en producción.
