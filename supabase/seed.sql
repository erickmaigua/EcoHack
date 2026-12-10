-- EcoHack: carga de zonas de riesgo en public.risk_zones desde datos OFICIALES validados.
-- Fuente prevista (ver src/data/ecuador_zones.geojson): SNGR, "Susceptibilidad a inundaciones".
--
-- Uso: pegar el GeoJSON validado (FeatureCollection, coordenadas lon/lat WGS84) entre
-- las marcas $geo$ y ejecutar en el SQL Editor. Se puede repetir sin duplicar filas.
-- Atributos esperados: dpa_despro, dpa_descan, dpa_despar, sui (ALTA | MEDIA | BAJA).
-- NO cargar datos de demostracion.
begin;
set local search_path = public, extensions;

do $do$
declare
  data jsonb := $geo${"type":"FeatureCollection","features":[]}$geo$::jsonb;
  cargadas int;
begin
  if jsonb_array_length(data -> 'features') = 0 then
    raise exception 'Sin datos: pega el GeoJSON oficial validado en seed.sql';
  end if;

  with f as (
    select feature -> 'properties' as p, feature -> 'geometry' as g
    from jsonb_array_elements(data -> 'features') as feature
  ),
  z as (
    select
      p ->> 'dpa_despro' as province,
      p ->> 'dpa_descan' as canton,
      p ->> 'dpa_despar' as zone_name,
      case upper(p ->> 'sui') when 'ALTA' then 3 when 'MEDIA' then 2 when 'BAJA' then 1 end as risk_level,
      g,
      st_pointonsurface(st_setsrid(st_geomfromgeojson(g::text), 4326)) as punto
    from f
  )
  insert into risk_zones (id, province, canton, zone_name, hazard_type, risk_level, lat, lng, geojson_polygon)
  select distinct on (id)
    md5(concat_ws('|', province, canton, zone_name, risk_level, g::text))::uuid as id,
    province, canton, zone_name, 'flood', risk_level, st_y(punto), st_x(punto), g
  from z
  where risk_level is not null  -- descarta "NO APLICABLE"
  on conflict (id) do update set
    risk_level = excluded.risk_level,
    geojson_polygon = excluded.geojson_polygon,
    updated_at = now();

  get diagnostics cargadas = row_count;
  raise notice 'Zonas cargadas o actualizadas: %', cargadas;
end
$do$;

commit;
