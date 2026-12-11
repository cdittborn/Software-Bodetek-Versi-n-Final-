-- Fachadas · costos con la metodología de la planilla de Pablo (Imagen › Fachadas). Pedido de Cristóbal.
-- ADITIVA. No borra, no actualiza y no agrega filas a tablas existentes:
--   1. fachada_intervenciones.m2_trabajados: columna nueva VACÍA y opcional (m² del trabajo si no es
--      la fachada entera; vacío = los m² de la fachada). Sirve para el valor m² = cotización ÷ m².
--   2. fachada_documento_repartos (tabla nueva, vacía): reparto de una factura o boleta entre varias
--      intervenciones (o una parte "Fuera de Fachadas"). Un documento sin reparto cuenta 100% para
--      su intervención, igual que hoy. Permisos iguales a fachada_documentos.
--   3. fachada_remuneraciones (tabla nueva, vacía): remuneración total del personal Bodetek por mes
--      y horas totales trabajadas (valor hora = total ÷ horas).
--   4. fachada_remuneracion_horas (tabla nueva, vacía): horas aproximadas de cada intervención en el mes
--      (monto asignado = horas × valor hora).
--      3 y 4: SOLO Gerente General (admin) y Administrador (pablo) pueden verlas y editarlas.
-- No toca Lluvias ni otros módulos. No aplicar en producción sin OK explícito.

-- ---------------------------------------------------------------------------
-- 1. m² trabajados
-- ---------------------------------------------------------------------------
alter table public.fachada_intervenciones
  add column m2_trabajados numeric(10, 2);

alter table public.fachada_intervenciones
  add constraint fachada_intervenciones_m2_trabajados_check
    check (m2_trabajados is null or m2_trabajados > 0);

comment on column public.fachada_intervenciones.m2_trabajados is
  'm² trabajados (opcional). Vacío = m² de la fachada (medidos o estimados). Valor m² = cotización de servicio ÷ m².';

-- ---------------------------------------------------------------------------
-- 2. Reparto de facturas y boletas
-- ---------------------------------------------------------------------------
create table public.fachada_documento_repartos (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null
    references public.fachada_documentos (id) on delete cascade,
  -- null = parte "Fuera de Fachadas" (no suma). restrict: no se borra una intervención que recibe una parte
  -- sin antes sacarla del reparto (así nunca queda una factura descuadrada sin aviso).
  intervencion_id uuid
    references public.fachada_intervenciones (id) on delete restrict,
  detalle_fuera text,
  monto_neto integer not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id),
  constraint fachada_documento_repartos_monto_check check (monto_neto >= 0),
  constraint fachada_documento_repartos_destino_check check (
    (intervencion_id is not null and detalle_fuera is null)
    or (intervencion_id is null and detalle_fuera is not null and length(btrim(detalle_fuera)) > 0)
  ),
  constraint fachada_documento_repartos_detalle_largo_check
    check (detalle_fuera is null or char_length(detalle_fuera) <= 500)
);

comment on table public.fachada_documento_repartos is
  'Partes de una factura o boleta de Fachadas (montos netos). Sin filas = 100% para la intervención del documento. '
  'La app exige que las partes sumen el neto del documento.';

create unique index fachada_documento_repartos_intervencion_unica
  on public.fachada_documento_repartos (documento_id, intervencion_id)
  where intervencion_id is not null;

create unique index fachada_documento_repartos_fuera_unica
  on public.fachada_documento_repartos (documento_id)
  where intervencion_id is null;

create index fachada_documento_repartos_intervencion_idx
  on public.fachada_documento_repartos (intervencion_id);

-- ---------------------------------------------------------------------------
-- 3. Remuneración del personal Bodetek por mes
-- ---------------------------------------------------------------------------
create table public.fachada_remuneraciones (
  id uuid primary key default gen_random_uuid(),
  -- Primer día del mes (2026-11-01 = noviembre 2026).
  mes date not null,
  monto_total integer not null,
  horas_totales numeric(8, 2) not null,
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id),
  constraint fachada_remuneraciones_mes_unico unique (mes),
  constraint fachada_remuneraciones_mes_check check (mes = date_trunc('month', mes)::date),
  constraint fachada_remuneraciones_monto_check check (monto_total > 0),
  constraint fachada_remuneraciones_horas_check check (horas_totales > 0),
  constraint fachada_remuneraciones_nota_largo_check check (nota is null or char_length(nota) <= 2000)
);

comment on table public.fachada_remuneraciones is
  'Remuneración total del personal Bodetek y horas totales trabajadas en el mes. Valor hora = monto_total ÷ horas_totales. '
  'Solo Gerente General y Administrador.';

create trigger fachada_remuneraciones_set_updated_at
  before update on public.fachada_remuneraciones
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Horas por intervención en el mes
-- ---------------------------------------------------------------------------
create table public.fachada_remuneracion_horas (
  id uuid primary key default gen_random_uuid(),
  remuneracion_id uuid not null
    references public.fachada_remuneraciones (id) on delete cascade,
  intervencion_id uuid not null
    references public.fachada_intervenciones (id) on delete restrict,
  horas numeric(8, 2) not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id),
  constraint fachada_remuneracion_horas_check check (horas > 0),
  constraint fachada_remuneracion_horas_unica unique (remuneracion_id, intervencion_id)
);

comment on table public.fachada_remuneracion_horas is
  'Horas aproximadas del personal Bodetek en una intervención de Fachadas durante el mes. '
  'Monto asignado = horas × valor hora del mes. Solo Gerente General y Administrador.';

create index fachada_remuneracion_horas_intervencion_idx
  on public.fachada_remuneracion_horas (intervencion_id);

-- ---------------------------------------------------------------------------
-- 5. Permisos (RLS)
-- ---------------------------------------------------------------------------

-- Repartos: igual que fachada_documentos (ver: todos los roles; crear y editar: admin, pablo y asistente;
-- borrar: admin y pablo) + la misma restricción por persona de Fachadas (ve_fachadas).
alter table public.fachada_documento_repartos enable row level security;

create policy "Roles can select fachada_documento_repartos" on public.fachada_documento_repartos
  for select to authenticated
  using (public.mi_rol() in ('admin', 'pablo', 'asistente', 'socio', 'cliente'));

create policy "Admin pablo asistente can insert fachada_documento_repartos" on public.fachada_documento_repartos
  for insert to authenticated
  with check (public.mi_rol() in ('admin', 'pablo', 'asistente'));

create policy "Admin pablo asistente can update fachada_documento_repartos" on public.fachada_documento_repartos
  for update to authenticated
  using (public.mi_rol() in ('admin', 'pablo', 'asistente'))
  with check (public.mi_rol() in ('admin', 'pablo', 'asistente'));

create policy "Admin pablo can delete fachada_documento_repartos" on public.fachada_documento_repartos
  for delete to authenticated
  using (public.mi_rol() in ('admin', 'pablo'));

create policy "Visibilidad fachadas" on public.fachada_documento_repartos
  as restrictive for select to authenticated
  using (public.ve_fachadas());

grant select, insert, update, delete on table public.fachada_documento_repartos to authenticated;
grant all on table public.fachada_documento_repartos to service_role;

-- Remuneración y horas: SOLO admin (Gerente General) y pablo (Administrador), para todo.
do $$
declare
  t text;
begin
  foreach t in array array['fachada_remuneraciones', 'fachada_remuneracion_horas']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.mi_rol() in (''admin'', ''pablo''))',
      'Admin pablo can select ' || t, t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.mi_rol() in (''admin'', ''pablo''))',
      'Admin pablo can insert ' || t, t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.mi_rol() in (''admin'', ''pablo'')) with check (public.mi_rol() in (''admin'', ''pablo''))',
      'Admin pablo can update ' || t, t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.mi_rol() in (''admin'', ''pablo''))',
      'Admin pablo can delete ' || t, t
    );
    execute format(
      'create policy "Visibilidad fachadas" on public.%I as restrictive for select to authenticated using (public.ve_fachadas())',
      t
    );
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;
