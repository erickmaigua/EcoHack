-- Idirion: puntaje comunitario verificable.
-- Aplicar después de schema.sql y policies.sql. Se puede volver a ejecutar tras revisar cambios.
begin;

alter table public.shelter_stays
  add column if not exists incident_status text not null default 'pending';
alter table public.shelter_stays
  drop constraint if exists shelter_stays_incident_status_check;
alter table public.shelter_stays
  add constraint shelter_stays_incident_status_check
  check (incident_status in ('pending', 'no_incident', 'incident_reported'));

create table if not exists public.community_point_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  source_type text not null check (source_type in ('mission', 'shelter', 'stay')),
  source_id uuid not null,
  points int4 not null check (points > 0),
  description text not null,
  created_at timestamptz not null default now(),
  unique (user_id, source_type, source_id)
);

alter table public.community_point_events enable row level security;
revoke all on public.community_point_events from anon, authenticated;
grant select on public.community_point_events to authenticated;
drop policy if exists community_points_read_own on public.community_point_events;
create policy community_points_read_own on public.community_point_events
  for select to authenticated using (user_id = auth.uid() or private.is_admin());

-- La app solo recibe SELECT; no puede insertar, editar ni borrar puntos.

create or replace function private.award_mission_points() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_severity int2;
  v_points int4;
  v_certified boolean;
  v_alert_author uuid;
begin
  -- Solo puntúa una transición real; no una misión creada ya como resuelta.
  if tg_op <> 'UPDATE'
     or old.mission_status not in ('accepted', 'on_way')
     or new.mission_status <> 'resolved'
     or nullif(btrim(new.field_notes), '') is null then
    return new;
  end if;

  select a.severity, u.brigadier_certified, a.user_id
    into v_severity, v_certified, v_alert_author
    from public.alerts a
    join public.users u on u.id = new.brigadier_id
    where a.id = new.alert_id;
  -- Una alerta creada por el mismo brigadista no cuenta como misión verificada.
  if not coalesce(v_certified, false) or v_alert_author = new.brigadier_id then return new; end if;
  v_points := case v_severity when 2 then 50 when 3 then 100 else 0 end;
  if v_points > 0 then
    insert into public.community_point_events(user_id, source_type, source_id, points, description)
    values (new.brigadier_id, 'mission', new.id, v_points,
      case v_severity when 2 then 'Misión de severidad media resuelta con novedad de campo'
                      else 'Misión de severidad alta resuelta con novedad de campo' end)
    on conflict (user_id, source_type, source_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists award_mission_points on public.brigadier_missions;
create trigger award_mission_points after insert or update of mission_status, field_notes
  on public.brigadier_missions for each row execute function private.award_mission_points();

create or replace function private.award_shelter_points() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_verified and new.status in ('open', 'full') then
    if tg_op = 'UPDATE' and old.is_verified and old.status in ('open', 'full') then
      return new;
    end if;
    insert into public.community_point_events(user_id, source_type, source_id, points, description)
    values (new.user_id, 'shelter', new.id, 40, 'Albergue verificado y activo')
    on conflict (user_id, source_type, source_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists award_shelter_points on public.shelters;
create trigger award_shelter_points after insert or update of is_verified, status
  on public.shelters for each row execute function private.award_shelter_points();

-- El anfitrión confirma el resultado después de que la familia haya salido.
-- Solo se otorgan puntos si confirma explícitamente que no hubo incidentes.
create or replace function public.confirm_shelter_stay_outcome(
  p_stay_id uuid,
  p_outcome text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_stay public.shelter_stays%rowtype;
  v_owner uuid;
begin
  if auth.uid() is null or p_outcome is null
     or p_outcome not in ('no_incident', 'incident_reported') then
    raise exception 'Resultado de estadía no válido';
  end if;

  select st.* into v_stay
    from public.shelter_stays st
    join public.shelters sh on sh.id = st.shelter_id
    where st.id = p_stay_id and sh.user_id = auth.uid()
    for update of st;
  if not found then raise exception 'No tienes permiso para confirmar esta estadía'; end if;
  if v_stay.status <> 'checked_out' then raise exception 'La familia aún no registra su salida'; end if;
  if v_stay.citizen_id = auth.uid() then
    raise exception 'No puedes confirmar como anfitrión una estadía propia';
  end if;
  if v_stay.incident_status <> 'pending' then raise exception 'El resultado de esta estadía ya fue confirmado'; end if;

  update public.shelter_stays set incident_status = p_outcome where id = p_stay_id;
  if p_outcome = 'no_incident' then
    select user_id into v_owner from public.shelters where id = v_stay.shelter_id;
    insert into public.community_point_events(user_id, source_type, source_id, points, description)
    values (v_owner, 'stay', p_stay_id, 40, 'Familia atendida: ingreso, salida y confirmación sin incidentes')
    on conflict (user_id, source_type, source_id) do nothing;
  end if;
end $$;
revoke all on function public.confirm_shelter_stay_outcome(uuid, text) from public, anon;
grant execute on function public.confirm_shelter_stay_outcome(uuid, text) to authenticated;

-- No se permite cambiar el resultado desde una escritura directa de la app.
create or replace function private.protect_stay_incident_status() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' then
    new.incident_status := old.incident_status;
  end if;
  return new;
end $$;
drop trigger if exists protect_stay_incident_status on public.shelter_stays;
create trigger protect_stay_incident_status before update of incident_status
  on public.shelter_stays for each row execute function private.protect_stay_incident_status();

-- Certificado de participación con código aleatorio verificable públicamente.
-- La emisión requiere consentimiento explícito porque la validación muestra el nombre.
create table if not exists public.community_certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  certificate_code uuid not null unique default gen_random_uuid(),
  recipient_name text not null,
  community_level text not null,
  total_points int4 not null check (total_points > 0),
  public_name_consent boolean not null check (public_name_consent),
  issued_at timestamptz not null default now(),
  unique (user_id, total_points, community_level)
);
alter table public.community_certificates enable row level security;
revoke all on public.community_certificates from anon, authenticated;
grant select on public.community_certificates to authenticated;
drop policy if exists community_certificates_read_own on public.community_certificates;
create policy community_certificates_read_own on public.community_certificates
  for select to authenticated using (user_id = auth.uid() or private.is_admin());
-- No hay permisos de escritura directa sobre certificados; solo los emite la RPC.

create or replace function public.issue_community_certificate(p_public_name_consent boolean)
returns table(certificate_code uuid, recipient_name text, community_level text, total_points int4, issued_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_user public.users%rowtype;
  v_points int4;
  v_mission boolean;
  v_host boolean;
  v_level text;
  v_code uuid;
  v_issued timestamptz;
begin
  if auth.uid() is null or not coalesce(p_public_name_consent, false) then
    raise exception 'Se requiere iniciar sesión y autorizar la validación pública del nombre';
  end if;
  select * into v_user from public.users where id = auth.uid();
  if not found then raise exception 'Perfil no encontrado'; end if;
  select coalesce(sum(points), 0)::int4,
         coalesce(bool_or(source_type = 'mission'), false),
         coalesce(bool_or(source_type in ('shelter', 'stay')), false)
    into v_points, v_mission, v_host
    from public.community_point_events where user_id = auth.uid();
  if v_points <= 0 then raise exception 'Aún no tienes puntos comunitarios verificados'; end if;
  v_level := case
    when v_mission and v_host then 'Referente Comunitario Minga'
    when v_mission then 'Rescatista'
    when v_host then 'Anfitrión Destacado'
    when v_user.brigadier_certified then 'Voluntario Activo'
    else 'Participante Comunitario'
  end;
  insert into public.community_certificates(user_id, recipient_name, community_level, total_points, public_name_consent)
  values (auth.uid(), v_user.full_name, v_level, v_points, true)
  on conflict (user_id, total_points, community_level) do nothing;
  select certificate_code, issued_at into v_code, v_issued
    from public.community_certificates
    where user_id = auth.uid() and total_points = v_points and community_level = v_level;
  return query select v_code, v_user.full_name, v_level, v_points, v_issued;
end $$;
revoke all on function public.issue_community_certificate(boolean) from public, anon;
grant execute on function public.issue_community_certificate(boolean) to authenticated;

create or replace function public.verify_community_certificate(p_code uuid)
returns table(recipient_name text, community_level text, total_points int4, issued_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.recipient_name, c.community_level, c.total_points, c.issued_at
    from public.community_certificates c where c.certificate_code = p_code;
$$;
revoke all on function public.verify_community_certificate(uuid) from public;
grant execute on function public.verify_community_certificate(uuid) to anon, authenticated;

commit;


