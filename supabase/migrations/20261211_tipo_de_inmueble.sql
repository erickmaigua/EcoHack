-- EcoHack: tipo de inmueble y capacidad máxima según el tipo.
-- No modifica ni borra datos. Se puede ejecutar más de una vez.
-- Ejecutar ANTES de publicar la app que envía shelter_type.
-- Los máximos deben coincidir con src/types/shelterTypes.ts.
begin;

-- Admite NULL: los albergues anteriores no tienen tipo.
alter table public.shelters add column if not exists shelter_type text;

alter table public.shelters drop constraint if exists shelters_type_check;
alter table public.shelters add constraint shelters_type_check
  check (shelter_type in ('apartment','house','community_center','school','university','coliseum','stadium'));

-- Con tipo NULL no hay máximo, para que los antiguos puedan seguir actualizando ocupados.
alter table public.shelters drop constraint if exists shelters_capacity_by_type_check;
alter table public.shelters add constraint shelters_capacity_by_type_check
  check (shelter_type is null or total_capacity <= case shelter_type
    when 'apartment' then 6
    when 'house' then 10
    when 'community_center' then 150
    when 'school' then 500
    when 'university' then 10000
    when 'coliseum' then 2000
    when 'stadium' then 10000
  end);

-- El tipo es obligatorio para altas nuevas y para cambiar la capacidad desde la app.
create or replace function private.shelters_require_type() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' or new.shelter_type is not null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- La app sincroniza con upsert: un albergue ya existente también pasa por aquí.
    if not exists (select 1 from shelters where id = new.id) then
      raise exception 'Debes indicar el tipo de inmueble' using errcode = 'check_violation';
    end if;
  elsif old.shelter_type is not null then
    raise exception 'No se puede quitar el tipo de inmueble' using errcode = 'check_violation';
  elsif new.total_capacity is distinct from old.total_capacity then
    raise exception 'Indica el tipo de inmueble para cambiar la capacidad' using errcode = 'check_violation';
  end if;
  return new;
end $$;

grant execute on function private.shelters_require_type() to authenticated;

create or replace trigger shelters_require_type before insert or update on public.shelters
for each row execute function private.shelters_require_type();

commit;
