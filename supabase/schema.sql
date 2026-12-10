-- EcoHack: 10 tablas, PostGIS y triggers. Ejecutar ANTES de policies.sql.
begin;

create extension if not exists postgis with schema extensions;
set local search_path = public, extensions;

-- ===================== TABLAS =====================

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  phone text,
  birth_date date not null,
  is_adult boolean not null default false,
  role text not null default 'citizen' check (role in ('citizen','brigadier','admin')),
  brigadier_certified boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.shelters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references public.users(id) on delete cascade,
  title text not null,
  address_reference text not null,
  lat double precision not null,
  lng double precision not null,
  geom geography(Point, 4326),
  total_capacity int4 not null check (total_capacity > 0),
  occupied_spots int4 not null default 0 check (occupied_spots >= 0 and occupied_spots <= total_capacity),
  is_owner_or_authorized boolean not null check (is_owner_or_authorized = true),
  is_verified boolean not null default false,
  status text not null default 'open' check (status in ('open','full','closed')),
  updated_at timestamptz not null default now()
);

create table if not exists public.shelter_services (
  id uuid primary key default gen_random_uuid(),
  shelter_id uuid not null references public.shelters(id) on delete cascade,
  service_code text not null check (service_code in ('water','backup_power','first_aid','accessibility','pets_allowed','food')),
  notes text,
  unique (shelter_id, service_code)
);

create table if not exists public.shelter_stays (
  id uuid primary key default gen_random_uuid(),
  shelter_id uuid not null references public.shelters(id) on delete cascade,
  citizen_id uuid not null references public.users(id),
  people_count int4 not null default 1 check (people_count >= 1 and people_count <= 15),
  special_needs text,
  status text not null default 'active' check (status in ('active','checked_out')),
  checked_in_at timestamptz not null default now(),
  checked_out_at timestamptz
);

create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  origin_type text not null default 'community' check (origin_type in ('community','official')),
  category text not null check (category in ('flood','landslide','road_block','medical')),
  severity int2 not null check (severity between 1 and 3),
  message varchar(140) not null,
  lat double precision not null,
  lng double precision not null,
  geom geography(Point, 4326),
  status text not null default 'pending' check (status in ('pending','in_progress','resolved')),
  created_at timestamptz not null default now()
);

create table if not exists public.brigadier_missions (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.alerts(id) on delete cascade,
  brigadier_id uuid not null references public.users(id),
  mission_status text not null default 'accepted' check (mission_status in ('accepted','on_way','resolved','cancelled')),
  field_notes varchar(200),
  accepted_at timestamptz not null default now(),
  on_way_at timestamptz,
  resolved_at timestamptz
);

create table if not exists public.brigadier_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references public.users(id) on delete cascade,
  score int4 not null check (score between 0 and 100),
  passed boolean not null,
  completed_at timestamptz not null default now()
);

create table if not exists public.brigadier_capabilities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  capability_type text not null check (capability_type in ('skill','equipment')),
  code text not null,
  detail text,
  unique (user_id, capability_type, code),
  check (
    (capability_type = 'skill' and code in ('first_aid','water_rescue','evacuation','logistics')) or
    (capability_type = 'equipment' and code in ('first_aid_kit','vehicle_4x4','flashlight_battery','radio_comms','rescue_tools'))
  )
);

create table if not exists public.risk_zones (
  id uuid primary key default gen_random_uuid(),
  province text not null,
  canton text not null,
  zone_name text not null,
  hazard_type text not null,
  risk_level int2 check (risk_level between 1 and 3),
  lat double precision,
  lng double precision,
  geojson_polygon jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.users(id),
  action text not null,
  target_table text not null,
  target_id uuid not null,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists shelters_geom_idx on public.shelters using gist (geom);
create index if not exists alerts_geom_idx on public.alerts using gist (geom);
create unique index if not exists one_active_stay_per_citizen
  on public.shelter_stays (citizen_id) where status = 'active';

-- ===================== FUNCIONES AUXILIARES =====================
-- Viven en "private" para que no se puedan llamar desde la API.

create schema if not exists private;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from users where id = auth.uid() and role = 'admin');
$$;

create or replace function private.is_adult() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from users where id = auth.uid()
                 and birth_date <= current_date - interval '18 years');
$$;

create or replace function private.is_certified() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from users where id = auth.uid() and brigadier_certified);
$$;

create or replace function private.owns_shelter(p_shelter uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from shelters where id = p_shelter and user_id = auth.uid());
$$;

create or replace function private.closed_by_admin(p_shelter uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select action = 'SUSPEND_SHELTER' from audit_logs
                   where target_table = 'shelters' and target_id = p_shelter
                     and action in ('VERIFY_SHELTER','SUSPEND_SHELTER')
                   order by created_at desc limit 1), false);
$$;

-- ===================== TRIGGERS =====================
-- current_user = 'authenticated' significa que la escritura llega directo desde la app.

-- users: calcula is_adult y protege role, brigadier_certified, birth_date y email
create or replace function private.users_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and not private.is_admin() then
    if tg_op = 'INSERT' then
      new.role := 'citizen';
      new.brigadier_certified := false;
      new.email := auth.jwt() ->> 'email';
    else
      new.role := old.role;
      new.brigadier_certified := old.brigadier_certified;
      new.birth_date := old.birth_date;
      new.email := old.email;
    end if;
  end if;
  new.is_adult := new.birth_date <= current_date - interval '18 years';
  return new;
end $$;

create or replace trigger users_guard before insert or update on public.users
for each row execute function private.users_guard();

-- shelters: geom, estado abierto/lleno y protección de la verificación
create or replace function private.shelters_guard() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if current_user = 'authenticated' and not private.is_admin() then
    if tg_op = 'INSERT' then
      new.is_verified := false;
    else
      new.is_verified := old.is_verified;
      new.user_id := old.user_id;
      if old.status = 'closed' and private.closed_by_admin(old.id) then
        new.status := 'closed';
      end if;
    end if;
  end if;
  if new.status <> 'closed' then
    new.status := case when new.occupied_spots >= new.total_capacity then 'full' else 'open' end;
  end if;
  new.geom := st_setsrid(st_makepoint(new.lng, new.lat), 4326)::geography;
  new.updated_at := now();
  return new;
end $$;

create or replace trigger shelters_guard before insert or update on public.shelters
for each row execute function private.shelters_guard();

-- shelter_stays: fecha de salida y datos que no cambian
create or replace function private.stays_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.shelter_id := old.shelter_id;
    new.citizen_id := old.citizen_id;
    -- una sincronización atrasada no puede reabrir una salida
    if old.status = 'checked_out' then
      new.status := 'checked_out';
      new.checked_out_at := old.checked_out_at;
      new.people_count := old.people_count;
    end if;
  end if;
  if new.status = 'checked_out' and new.checked_out_at is null then
    new.checked_out_at := now();
  end if;
  return new;
end $$;

create or replace trigger stays_guard before insert or update on public.shelter_stays
for each row execute function private.stays_guard();

-- shelter_stays -> shelters.occupied_spots (suma la diferencia; respeta el ajuste manual +/-)
create or replace function private.stays_recount() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_shelter uuid;
  v_delta int := 0;
  s record;
begin
  if tg_op <> 'INSERT' then
    v_shelter := old.shelter_id;
    if old.status = 'active' then v_delta := v_delta - old.people_count; end if;
  end if;
  if tg_op <> 'DELETE' then
    v_shelter := new.shelter_id;
    if new.status = 'active' then v_delta := v_delta + new.people_count; end if;
  end if;
  if v_delta = 0 then return null; end if;

  select occupied_spots, total_capacity, status into s
    from shelters where id = v_shelter for update;
  if not found then return null; end if;

  if v_delta > 0 and s.status = 'closed' then
    raise exception 'El albergue está cerrado';
  end if;
  if v_delta > 0 and s.occupied_spots + v_delta > s.total_capacity then
    raise exception 'No hay cupos suficientes en el albergue';
  end if;

  update shelters
     set occupied_spots = greatest(0, s.occupied_spots + v_delta)
   where id = v_shelter;
  return null;
end $$;

create or replace trigger stays_recount after insert or update or delete on public.shelter_stays
for each row execute function private.stays_recount();

-- alerts: geom; el autor no cambia el estado a mano
create or replace function private.alerts_guard() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if tg_op = 'UPDATE' and current_user = 'authenticated' and not private.is_admin() then
    new.status := old.status;
    new.user_id := old.user_id;
  end if;
  new.geom := st_setsrid(st_makepoint(new.lng, new.lat), 4326)::geography;
  return new;
end $$;

create or replace trigger alerts_guard before insert or update on public.alerts
for each row execute function private.alerts_guard();

-- brigadier_missions: marcas de tiempo
create or replace function private.missions_times() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.mission_status = 'on_way' and new.on_way_at is null then new.on_way_at := now(); end if;
  if new.mission_status = 'resolved' and new.resolved_at is null then new.resolved_at := now(); end if;
  return new;
end $$;

create or replace trigger missions_times before insert or update on public.brigadier_missions
for each row execute function private.missions_times();

-- brigadier_missions -> alerts.status
create or replace function private.missions_alert_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update alerts set status = case
    when exists (select 1 from brigadier_missions where alert_id = new.alert_id and mission_status = 'resolved') then 'resolved'
    when exists (select 1 from brigadier_missions where alert_id = new.alert_id and mission_status in ('accepted','on_way')) then 'in_progress'
    else 'pending' end
  where id = new.alert_id;
  return null;
end $$;

create or replace trigger missions_alert_status after insert or update on public.brigadier_missions
for each row execute function private.missions_alert_status();

-- brigadier_courses: passed se calcula, no se confía en la app
create or replace function private.courses_passed() returns trigger
language plpgsql set search_path = public as $$
begin
  new.passed := new.score >= 80;
  return new;
end $$;

create or replace trigger courses_passed before insert or update on public.brigadier_courses
for each row execute function private.courses_passed();

-- certificación: curso aprobado Y al menos una capacidad declarada (secciones 2.1 y RF-04)
create or replace function private.certify_brigadier() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update users
     set brigadier_certified = true,
         role = case when role = 'citizen' then 'brigadier' else role end
   where id = new.user_id
     and birth_date <= current_date - interval '18 years'
     and exists (select 1 from brigadier_courses c where c.user_id = new.user_id and c.passed)
     and exists (select 1 from brigadier_capabilities k where k.user_id = new.user_id)
     and not coalesce((select action = 'SUSPEND_BRIGADIER' from audit_logs
                       where target_table = 'users' and target_id = new.user_id
                         and action in ('VERIFY_BRIGADIER','SUSPEND_BRIGADIER')
                       order by created_at desc limit 1), false);
  return null;
end $$;

create or replace trigger certify_from_course after insert or update on public.brigadier_courses
for each row execute function private.certify_brigadier();

create or replace trigger certify_from_capability after insert on public.brigadier_capabilities
for each row execute function private.certify_brigadier();

-- audit_logs: inmutable; el upsert de la app que reintenta un id ya guardado no cambia nada
create or replace function private.audit_logs_immutable() returns trigger
language plpgsql set search_path = public as $$
begin
  return null;
end $$;

create or replace trigger audit_logs_immutable before update on public.audit_logs
for each row execute function private.audit_logs_immutable();

commit;
