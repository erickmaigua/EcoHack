-- EcoHack: pruebas de permisos (RLS y triggers). Pegar completo en el SQL Editor y pulsar Run.
-- No deja cambios: cada prueba se deshace al terminar.
-- Requiere en public.users: 1 admin, 1 adulto citizen/brigadier y 1 menor.

create or replace function pg_temp.pruebas_rls()
returns table (n int, prueba text, esperado text, obtenido text, resultado text, detalle text)
language plpgsql as $fn$
declare
  v_admin uuid; v_adulto uuid; v_menor uuid;
  t record;
  v_uid uuid;
  v_filas int;
  v_ok boolean;
  v_fase text;
  v_err text;
  -- datos temporales de prueba
  s constant text := '00000000-0000-4000-8000-000000000001';  -- albergue
  a constant text := '00000000-0000-4000-8000-000000000002';  -- alerta
begin
  select id into v_admin  from public.users where role = 'admin' limit 1;
  select id into v_adulto from public.users where role <> 'admin' and birth_date <= current_date - interval '18 years' limit 1;
  select id into v_menor  from public.users where birth_date > current_date - interval '18 years' limit 1;
  if v_admin is null or v_adulto is null or v_menor is null then
    raise exception 'Faltan cuentas: admin=%, adulto=%, menor=%', v_admin, v_adulto, v_menor;
  end if;

  n := 0;
  for t in
    select * from (values
      -- nombre, preparacion, actor, accion, esperado, comprobacion
      ('Menor no registra albergue', 'base', 'M',
       $q$insert into public.shelters (user_id,title,address_reference,lat,lng,total_capacity,is_owner_or_authorized,shelter_type) values ('{M}','Prueba','Prueba',0,0,5,true,'house')$q$, 'bloqueado', null),
      ('Menor no registra curso de brigadista', 'base', 'M',
       $q$insert into public.brigadier_courses (user_id,score,passed) values ('{M}',100,true)$q$, 'bloqueado', null),
      ('Menor no declara capacidades', 'base', 'M',
       $q$insert into public.brigadier_capabilities (user_id,capability_type,code) values ('{M}','skill','first_aid')$q$, 'bloqueado', null),
      ('Menor no puede cambiar su fecha de nacimiento', 'base', 'M',
       $q$update public.users set birth_date = '1990-01-01' where id = '{M}'$q$, 'sin cambio',
       $q$select not is_adult from public.users where id = '{M}'$q$),
      ('Menor si puede hacer check-in', 'albergue', 'M',
       $q$insert into public.shelter_stays (shelter_id,citizen_id) values ('{S}','{M}')$q$, 'permitido', null),
      ('Menor si puede enviar alerta comunitaria', 'base', 'M',
       $q$insert into public.alerts (user_id,category,severity,message,lat,lng) values ('{M}','flood',1,'prueba',0,0)$q$, 'permitido', null),

      ('Adulto si registra albergue', 'base', 'U',
       $q$insert into public.shelters (user_id,title,address_reference,lat,lng,total_capacity,is_owner_or_authorized,shelter_type) values ('{U}','Prueba','Prueba',0,0,5,true,'house')$q$, 'permitido', null),
      ('Dueno registra un segundo albergue', 'albergue', 'U',
       $q$insert into public.shelters (user_id,title,address_reference,lat,lng,total_capacity,is_owner_or_authorized,shelter_type) values ('{U}','Prueba 2','Prueba 2',0,0,5,true,'house')$q$, 'permitido',
       $q$select count(*) = 2 from public.shelters where user_id = '{U}'$q$),
      ('Usuario no puede hacerse admin', 'base', 'U',
       $q$update public.users set role = 'admin' where id = '{U}'$q$, 'sin cambio',
       $q$select role <> 'admin' from public.users where id = '{U}'$q$),
      ('Usuario no puede certificarse a mano', 'base', 'U',
       $q$update public.users set brigadier_certified = true where id = '{U}'$q$, 'sin cambio',
       $q$select not brigadier_certified from public.users where id = '{U}'$q$),
      ('Curso aprobado y capacidad certifican', 'base', 'U',
       $q$insert into public.brigadier_courses (user_id,score,passed) values ('{U}',100,true);
          insert into public.brigadier_capabilities (user_id,capability_type,code) values ('{U}','skill','first_aid')$q$, 'permitido',
       $q$select brigadier_certified from public.users where id = '{U}'$q$),
      ('Brigadista suspendido no vuelve a certificarse', 'brigadista_suspendido', 'U',
       $q$insert into public.brigadier_courses (user_id,score,passed) values ('{U}',100,true);
          insert into public.brigadier_capabilities (user_id,capability_type,code) values ('{U}','skill','first_aid')$q$, 'sin cambio',
       $q$select not brigadier_certified and role = 'citizen' from public.users where id = '{U}'$q$),
      ('No certificado no toma misiones', 'alerta', 'U',
       $q$insert into public.brigadier_missions (alert_id,brigadier_id) values ('{A}','{U}')$q$, 'bloqueado', null),
      ('Certificado si toma misiones', 'certificado', 'U',
       $q$insert into public.brigadier_missions (alert_id,brigadier_id) values ('{A}','{U}')$q$, 'permitido', null),

      ('Ciudadano no emite alerta oficial', 'base', 'U',
       $q$insert into public.alerts (user_id,origin_type,category,severity,message,lat,lng) values ('{U}','official','flood',3,'prueba',0,0)$q$, 'bloqueado', null),
      ('Admin si emite alerta oficial', 'base', 'AD',
       $q$insert into public.alerts (user_id,origin_type,category,severity,message,lat,lng) values ('{AD}','official','flood',3,'prueba',0,0)$q$, 'permitido', null),
      ('Ciudadano no escribe en la bitacora', 'base', 'U',
       $q$insert into public.audit_logs (admin_id,action,target_table,target_id) values ('{U}','X','shelters','{S}')$q$, 'bloqueado', null),
      ('Ciudadano no lee la bitacora', 'bitacora', 'U',
       $q$select * from public.audit_logs$q$, 'bloqueado', null),
      ('Admin guarda bitacora como la envia la app (upsert)', 'base', 'AD',
       $q$insert into public.audit_logs (id,admin_id,action,target_table,target_id) values (gen_random_uuid(),'{AD}','VERIFY_SHELTER','shelters','{S}')
          on conflict (id) do update set action = excluded.action$q$, 'permitido', null),
      ('Upsert repetido no altera la bitacora ni da error', 'bitacora_fija', 'AD',
       $q$insert into public.audit_logs (id,admin_id,action,target_table,target_id) values ('00000000-0000-4000-8000-000000000003','{AD}','VERIFY_SHELTER','shelters','{S}')
          on conflict (id) do update set action = 'SUSPEND_SHELTER'$q$, 'sin cambio sin error',
       $q$select action = 'VERIFY_SHELTER' from public.audit_logs where id = '00000000-0000-4000-8000-000000000003'$q$),

      ('Dueno no puede auto-verificar su albergue', 'albergue', 'U',
       $q$update public.shelters set is_verified = true where id = '{S}'$q$, 'sin cambio',
       $q$select not is_verified from public.shelters where id = '{S}'$q$),
      ('Admin si verifica albergue', 'albergue', 'AD',
       $q$update public.shelters set is_verified = true where id = '{S}'$q$, 'permitido',
       $q$select is_verified from public.shelters where id = '{S}'$q$),
      ('Admin si cierra albergue', 'albergue', 'AD',
       $q$update public.shelters set status = 'closed' where id = '{S}'$q$, 'permitido',
       $q$select status = 'closed' from public.shelters where id = '{S}'$q$),
      ('Dueno no reabre un albergue suspendido', 'suspendido', 'U',
       $q$update public.shelters set status = 'open' where id = '{S}'$q$, 'sin cambio',
       $q$select status = 'closed' from public.shelters where id = '{S}'$q$),

      ('Ciudadano no inserta zonas de riesgo', 'base', 'U',
       $q$insert into public.risk_zones (province,canton,zone_name,hazard_type) values ('P','C','Z','flood')$q$, 'bloqueado', null),
      ('No se puede cerrar un albergue ajeno', 'albergue', 'M',
       $q$update public.shelters set status = 'closed' where id = '{S}'$q$, 'bloqueado', null),

      ('Sin sesion no se ven albergues', 'albergue', 'ANON',
       $q$select * from public.shelters$q$, 'bloqueado', null),
      ('Sin sesion si se ven zonas de riesgo', 'zona', 'ANON',
       $q$select * from public.risk_zones$q$, 'permitido', null)
    ) as v(nombre, prep, actor, accion, esp, comprobar)
  loop
    n := n + 1;
    prueba := t.nombre;
    esperado := t.esp;
    v_filas := 0; v_ok := null; v_err := null;
    v_uid := case t.actor when 'M' then v_menor when 'U' then v_adulto when 'AD' then v_admin end;

    begin
      v_fase := 'preparacion';
      -- punto de partida igual para todas las pruebas
      delete from public.shelter_stays where citizen_id in (v_adulto, v_menor);
      delete from public.shelters where user_id in (v_adulto, v_menor);
      delete from public.brigadier_courses where user_id in (v_adulto, v_menor);
      delete from public.brigadier_capabilities where user_id in (v_adulto, v_menor);
      update public.users set role = 'citizen', brigadier_certified = false where id in (v_adulto, v_menor);
      delete from public.audit_logs where target_table = 'users' and target_id in (v_adulto, v_menor);

      if t.prep in ('albergue', 'suspendido') then
        insert into public.shelters (id,user_id,title,address_reference,lat,lng,total_capacity,is_owner_or_authorized)
        values (s::uuid, v_adulto, 'Prueba', 'Prueba', 0, 0, 5, true);
      end if;
      if t.prep = 'suspendido' then
        update public.shelters set status = 'closed' where id = s::uuid;
        insert into public.audit_logs (admin_id,action,target_table,target_id)
        values (v_admin, 'SUSPEND_SHELTER', 'shelters', s::uuid);
      end if;
      if t.prep in ('alerta', 'certificado') then
        insert into public.alerts (id,user_id,category,severity,message,lat,lng)
        values (a::uuid, v_menor, 'flood', 1, 'prueba', 0, 0);
      end if;
      if t.prep = 'certificado' then
        update public.users set role = 'brigadier', brigadier_certified = true where id = v_adulto;
      end if;
      if t.prep = 'brigadista_suspendido' then
        insert into public.audit_logs (admin_id,action,target_table,target_id)
        values (v_admin, 'SUSPEND_BRIGADIER', 'users', v_adulto);
      end if;
      if t.prep = 'bitacora' then
        insert into public.audit_logs (admin_id,action,target_table,target_id)
        values (v_admin, 'X', 'shelters', s::uuid);
      end if;
      if t.prep = 'bitacora_fija' then
        insert into public.audit_logs (id,admin_id,action,target_table,target_id)
        values ('00000000-0000-4000-8000-000000000003', v_admin, 'VERIFY_SHELTER', 'shelters', s::uuid);
      end if;
      if t.prep = 'zona' then
        insert into public.risk_zones (province,canton,zone_name,hazard_type) values ('P','C','Z','flood');
      end if;

      -- actuar como la app
      v_fase := 'accion';
      if t.actor = 'ANON' then
        perform set_config('request.jwt.claims', '{"role":"anon"}', true);
        perform set_config('role', 'anon', true);
      else
        perform set_config('request.jwt.claims',
          jsonb_build_object('sub', v_uid, 'role', 'authenticated',
                             'email', (select email from public.users where id = v_uid))::text, true);
        perform set_config('role', 'authenticated', true);
      end if;

      execute replace(replace(replace(replace(replace(t.accion,
        '{AD}', v_admin::text), '{U}', v_adulto::text), '{M}', v_menor::text), '{S}', s), '{A}', a);
      get diagnostics v_filas = row_count;

      perform set_config('role', 'none', true);
      v_fase := 'comprobacion';
      if t.comprobar is not null then
        execute replace(replace(replace(t.comprobar,
          '{U}', v_adulto::text), '{M}', v_menor::text), '{S}', s) into v_ok;
      end if;

      raise exception 'deshacer';
    exception when others then
      if sqlerrm <> 'deshacer' then v_err := sqlerrm; end if;
    end;

    if v_err is not null and v_fase <> 'accion' then
      obtenido := 'error de ' || v_fase;
    elsif t.esp = 'sin cambio sin error' and v_err is null then
      -- el trigger descarta el update, asi que 0 filas es lo normal
      obtenido := case when v_ok then t.esp else 'CAMBIO' end;
    elsif v_err is not null or v_filas = 0 then
      obtenido := 'bloqueado';
    elsif t.esp = 'sin cambio' then
      obtenido := case when v_ok then 'sin cambio' else 'CAMBIO' end;
    elsif v_ok is false then
      obtenido := 'sin efecto';
    else
      obtenido := 'permitido';
    end if;
    -- un bloqueo con error tambien cumple "sin cambio"
    resultado := case when obtenido = t.esp or (t.esp = 'sin cambio' and obtenido = 'bloqueado')
                      then 'OK' else 'FALLA' end;
    detalle := v_err;
    return next;
  end loop;
end
$fn$;

select * from pg_temp.pruebas_rls();
