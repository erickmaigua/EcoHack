-- EcoHack: permite varios albergues por usuario.
-- Quita solo la restricción UNIQUE de shelters.user_id; no modifica datos.
-- La clave foránea y el NOT NULL se mantienen. Se puede ejecutar más de una vez.
alter table public.shelters drop constraint if exists shelters_user_id_key;
