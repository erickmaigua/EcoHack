-- EcoHack: permisos y Row Level Security. Ejecutar DESPUÉS de schema.sql.
begin;

alter table public.users enable row level security;
alter table public.shelters enable row level security;
alter table public.shelter_services enable row level security;
alter table public.shelter_stays enable row level security;
alter table public.alerts enable row level security;
alter table public.brigadier_missions enable row level security;
alter table public.brigadier_courses enable row level security;
alter table public.brigadier_capabilities enable row level security;
alter table public.risk_zones enable row level security;
alter table public.audit_logs enable row level security;

-- ===================== PERMISOS (GRANT) =====================
revoke all on
  public.users, public.shelters, public.shelter_services, public.shelter_stays, public.alerts,
  public.brigadier_missions, public.brigadier_courses, public.brigadier_capabilities,
  public.risk_zones, public.audit_logs
from anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

grant select, insert, update on public.users, public.shelter_stays, public.alerts,
  public.brigadier_missions, public.brigadier_courses to authenticated;
grant select, insert, update, delete on public.shelters, public.shelter_services,
  public.brigadier_capabilities, public.risk_zones to authenticated;
grant select, insert, update on public.audit_logs to authenticated;
grant select on public.risk_zones to anon;
grant all on all tables in schema public to service_role;

-- ===================== POLÍTICAS =====================

-- users
drop policy if exists users_select on public.users;
create policy users_select on public.users for select to authenticated
  using (id = auth.uid() or private.is_admin());
drop policy if exists users_insert on public.users;
create policy users_insert on public.users for insert to authenticated
  with check (id = auth.uid());
drop policy if exists users_update on public.users;
create policy users_update on public.users for update to authenticated
  using (id = auth.uid() or private.is_admin())
  with check (id = auth.uid() or private.is_admin());

-- shelters: todos consultan; solo +18 registra el suyo
drop policy if exists shelters_select on public.shelters;
create policy shelters_select on public.shelters for select to authenticated using (true);
drop policy if exists shelters_insert on public.shelters;
create policy shelters_insert on public.shelters for insert to authenticated
  with check ((user_id = auth.uid() and private.is_adult()) or private.is_admin());
drop policy if exists shelters_update on public.shelters;
create policy shelters_update on public.shelters for update to authenticated
  using (user_id = auth.uid() or private.is_admin())
  with check (user_id = auth.uid() or private.is_admin());
drop policy if exists shelters_delete on public.shelters;
create policy shelters_delete on public.shelters for delete to authenticated
  using (user_id = auth.uid() or private.is_admin());

-- shelter_services
drop policy if exists services_select on public.shelter_services;
create policy services_select on public.shelter_services for select to authenticated using (true);
drop policy if exists services_write on public.shelter_services;
create policy services_write on public.shelter_services for all to authenticated
  using (private.owns_shelter(shelter_id) or private.is_admin())
  with check (private.owns_shelter(shelter_id) or private.is_admin());

-- shelter_stays: el refugiado, el dueño del albergue y el admin
drop policy if exists stays_select on public.shelter_stays;
create policy stays_select on public.shelter_stays for select to authenticated
  using (citizen_id = auth.uid() or private.owns_shelter(shelter_id) or private.is_admin());
drop policy if exists stays_insert on public.shelter_stays;
create policy stays_insert on public.shelter_stays for insert to authenticated
  with check (citizen_id = auth.uid() or private.is_admin());
drop policy if exists stays_update on public.shelter_stays;
create policy stays_update on public.shelter_stays for update to authenticated
  using (citizen_id = auth.uid() or private.owns_shelter(shelter_id) or private.is_admin())
  with check (citizen_id = auth.uid() or private.owns_shelter(shelter_id) or private.is_admin());

-- alerts: las oficiales solo las crea o edita el admin
drop policy if exists alerts_select on public.alerts;
create policy alerts_select on public.alerts for select to authenticated using (true);
drop policy if exists alerts_insert on public.alerts;
create policy alerts_insert on public.alerts for insert to authenticated
  with check ((user_id = auth.uid() and origin_type = 'community') or private.is_admin());
drop policy if exists alerts_update on public.alerts;
create policy alerts_update on public.alerts for update to authenticated
  using ((user_id = auth.uid() and origin_type = 'community') or private.is_admin())
  with check ((user_id = auth.uid() and origin_type = 'community') or private.is_admin());

-- brigadier_missions: solo brigadistas certificados
drop policy if exists missions_select on public.brigadier_missions;
create policy missions_select on public.brigadier_missions for select to authenticated
  using (private.is_certified() or private.is_admin());
drop policy if exists missions_insert on public.brigadier_missions;
create policy missions_insert on public.brigadier_missions for insert to authenticated
  with check ((brigadier_id = auth.uid() and private.is_certified()) or private.is_admin());
drop policy if exists missions_update on public.brigadier_missions;
create policy missions_update on public.brigadier_missions for update to authenticated
  using ((brigadier_id = auth.uid() and private.is_certified()) or private.is_admin())
  with check ((brigadier_id = auth.uid() and private.is_certified()) or private.is_admin());

-- brigadier_courses: solo +18
drop policy if exists courses_select on public.brigadier_courses;
create policy courses_select on public.brigadier_courses for select to authenticated
  using (user_id = auth.uid() or private.is_admin());
drop policy if exists courses_insert on public.brigadier_courses;
create policy courses_insert on public.brigadier_courses for insert to authenticated
  with check (user_id = auth.uid() and private.is_adult());
drop policy if exists courses_update on public.brigadier_courses;
create policy courses_update on public.brigadier_courses for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and private.is_adult());

-- brigadier_capabilities: solo +18
drop policy if exists capabilities_select on public.brigadier_capabilities;
create policy capabilities_select on public.brigadier_capabilities for select to authenticated
  using (user_id = auth.uid() or private.is_admin());
drop policy if exists capabilities_write on public.brigadier_capabilities;
create policy capabilities_write on public.brigadier_capabilities for all to authenticated
  using (user_id = auth.uid() or private.is_admin())
  with check ((user_id = auth.uid() and private.is_adult()) or private.is_admin());

-- risk_zones: lectura pública, escritura admin
drop policy if exists zones_select on public.risk_zones;
create policy zones_select on public.risk_zones for select to anon, authenticated using (true);
drop policy if exists zones_write on public.risk_zones;
create policy zones_write on public.risk_zones for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- audit_logs: solo admin; no se borran. El update solo existe para el upsert de la app:
-- el trigger audit_logs_immutable (schema.sql) lo descarta.
drop policy if exists audit_select on public.audit_logs;
create policy audit_select on public.audit_logs for select to authenticated
  using (private.is_admin());
drop policy if exists audit_insert on public.audit_logs;
create policy audit_insert on public.audit_logs for insert to authenticated
  with check (private.is_admin() and admin_id = auth.uid());
drop policy if exists audit_update on public.audit_logs;
create policy audit_update on public.audit_logs for update to authenticated
  using (private.is_admin())
  with check (private.is_admin() and admin_id = auth.uid());

commit;
