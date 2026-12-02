-- =============================================================================
-- MARCAS "NO INCLUIDO EN SU INSPECCIÓN" · SQL para el editor de Supabase (paso 1)
-- =============================================================================
-- Crea la tabla nueva de marcas. No cambia ninguna tabla ni función existente.
-- Todo va entre BEGIN y COMMIT: si algo falla, no se cambia nada.
-- Para deshacerlo: 5-deshacer-tabla-marcas.sql
-- (Es supabase/migrations/20261202120000_informe_marcas_liquidador.sql entre BEGIN y COMMIT.)
-- =============================================================================

BEGIN;

do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261202120000') then
    raise exception '20261202120000 ya está aplicada';
  end if;
end $$;

-- INICIO MIGRACIÓN
-- =============================================================================
-- Informe para el seguro: marcas "No incluido en su inspección"
-- =============================================================================
-- Lo que Bodetek levantó y el liquidador no anotó en su anexo de inspección.
--   - tipo_problema null  = marca del recinto completo; motivo 'no_levantado' o 'solo_fotos'.
--   - tipo_problema zona  = esa zona no aparece en su inspección; motivo 'zona_no_anotada'.
--   - por_revisar         = propuesta que todavía no se confirma: el liquidador no la ve.
-- Tabla nueva y aparte: no cambia ninguna tabla ni función existente.
-- Permisos iguales al resto del informe: solo admin y pablo, y solo si ven el evento.
-- =============================================================================

do $$
begin
  if to_regclass('public.informe_seguro_marcas_liquidador') is not null then
    raise exception 'La tabla informe_seguro_marcas_liquidador ya existe: esta migración ya se aplicó';
  end if;
  if to_regclass('public.informes_seguro') is null then
    raise exception 'Falta la tabla informes_seguro (migraciones del informe para el seguro)';
  end if;
  if to_regprocedure('public.ve_informe(uuid)') is null then
    raise exception 'Falta la función ve_informe (migración de visibilidad por persona)';
  end if;
end $$;

create table public.informe_seguro_marcas_liquidador (
  id uuid primary key default gen_random_uuid(),
  informe_id uuid not null references public.informes_seguro (id) on delete cascade,
  trabajo_id uuid not null references public.trabajos (id) on delete cascade,
  tipo_problema text check (tipo_problema in ('techumbre', 'cielo', 'electrico', 'suciedad_piso')),
  motivo text not null check (motivo in ('no_levantado', 'solo_fotos', 'zona_no_anotada')),
  por_revisar boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id) default auth.uid(),
  constraint informe_seguro_marcas_motivo_check check (
    (tipo_problema is null and motivo in ('no_levantado', 'solo_fotos'))
    or (tipo_problema is not null and motivo = 'zona_no_anotada')
  )
);

comment on table public.informe_seguro_marcas_liquidador is
  'Marcas "No incluido en su inspección" del informe para el seguro (lo que el liquidador no anotó).';

-- Una marca por recinto (tipo_problema null) y una por zona.
create unique index informe_seguro_marcas_unica
  on public.informe_seguro_marcas_liquidador (informe_id, trabajo_id, coalesce(tipo_problema, ''));
create index informe_seguro_marcas_informe on public.informe_seguro_marcas_liquidador (informe_id);

alter table public.informe_seguro_marcas_liquidador enable row level security;
revoke all on table public.informe_seguro_marcas_liquidador from public, anon, authenticated;

create policy informe_seguro_marcas_select_admin_pablo on public.informe_seguro_marcas_liquidador
  for select to authenticated using (public.mi_rol() in ('admin', 'pablo'));
create policy informe_seguro_marcas_insert_admin_pablo on public.informe_seguro_marcas_liquidador
  for insert to authenticated with check (public.mi_rol() in ('admin', 'pablo'));
create policy informe_seguro_marcas_update_admin_pablo on public.informe_seguro_marcas_liquidador
  for update to authenticated
  using (public.mi_rol() in ('admin', 'pablo'))
  with check (public.mi_rol() in ('admin', 'pablo'));
create policy informe_seguro_marcas_delete_admin_pablo on public.informe_seguro_marcas_liquidador
  for delete to authenticated using (public.mi_rol() in ('admin', 'pablo'));

create policy "Visibilidad informe_seguro_marcas_liquidador"
  on public.informe_seguro_marcas_liquidador
  as restrictive
  for all
  to authenticated
  using (public.ve_informe(informe_id))
  with check (public.ve_informe(informe_id));

grant select, insert, update, delete on table public.informe_seguro_marcas_liquidador to authenticated;
grant all on table public.informe_seguro_marcas_liquidador to service_role;
-- FIN MIGRACIÓN

insert into supabase_migrations.schema_migrations (version, name)
values ('20261202120000', 'informe_marcas_liquidador');

COMMIT;

notify pgrst, 'reload schema';
