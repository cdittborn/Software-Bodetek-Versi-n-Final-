-- Fachadas · liquidaciones de sueldo por maestro (Imagen › Fachadas). Pedido de Cristóbal (2026-12-15).
-- ADITIVA. No borra, no actualiza y no quita filas de tablas existentes:
--   1. fachada_maestros (tabla nueva): nombres de los maestros de Bodetek.
--   2. fachada_liquidaciones (tabla nueva): liquidación de sueldo por maestro y mes: monto, horas totales
--      trabajadas en el mes y el PDF (guardado en el almacenamiento privado "fachadas-liquidaciones").
--   3. fachada_liquidacion_horas (tabla nueva): horas de ese maestro en cada intervención.
--      Monto de la intervención = liquidación ÷ horas del mes × horas en la intervención.
--      1, 2 y 3: SOLO Gerente General (admin) y Administrador (pablo) pueden verlas y editarlas.
--   4. COPIA (sin cambiarla) la "Remuneración personal" que ya existe (fachada_remuneraciones y
--      fachada_remuneracion_horas) como liquidaciones del maestro "Personal Bodetek (remuneración mensual
--      antigua)": mismo mes, monto, horas y horas por intervención, así el cálculo da lo mismo.
--      Las tablas antiguas quedan intactas (la app deja de leerlas).
--   5. Función fachada_mano_obra_visible(): entrega la mano de obra escrita a mano de cada intervención.
--      En las de Maestros Bodetek (o sin ejecutor) el monto solo va al Gerente General y al Administrador.
--      La protección de la columna en sí va en 20261215140000 (después de publicar la app nueva).
-- No toca Lluvias ni otros módulos. No aplicar en producción sin OK explícito.

-- ---------------------------------------------------------------------------
-- 1. Maestros
-- ---------------------------------------------------------------------------
create table public.fachada_maestros (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id),
  constraint fachada_maestros_nombre_check check (char_length(btrim(nombre)) between 1 and 120)
);

comment on table public.fachada_maestros is
  'Maestros de Bodetek (para las liquidaciones de sueldo de Fachadas). Solo Gerente General y Administrador.';

create unique index fachada_maestros_nombre_unico
  on public.fachada_maestros (lower(btrim(nombre)));

create trigger fachada_maestros_set_updated_at
  before update on public.fachada_maestros
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Liquidaciones por maestro y mes
-- ---------------------------------------------------------------------------
create table public.fachada_liquidaciones (
  id uuid primary key default gen_random_uuid(),
  maestro_id uuid not null,
  -- Primer día del mes (2026-11-01 = noviembre 2026).
  mes date not null,
  monto integer not null,
  horas_totales numeric(8, 2) not null,
  nota text,
  -- PDF en el almacenamiento privado "fachadas-liquidaciones" (ruta dentro del bucket).
  archivo_path text,
  archivo_nombre text,
  -- Fila de fachada_remuneraciones de la que se copió (solo las copiadas por este SQL).
  remuneracion_antigua_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id),
  constraint fachada_liquidaciones_maestro_fkey
    foreign key (maestro_id) references public.fachada_maestros (id) on delete restrict,
  constraint fachada_liquidaciones_remuneracion_antigua_fkey
    foreign key (remuneracion_antigua_id) references public.fachada_remuneraciones (id) on delete set null,
  constraint fachada_liquidaciones_maestro_mes_unica unique (maestro_id, mes),
  constraint fachada_liquidaciones_remuneracion_antigua_unica unique (remuneracion_antigua_id),
  constraint fachada_liquidaciones_mes_check check (mes = date_trunc('month', mes)::date),
  constraint fachada_liquidaciones_monto_check check (monto > 0),
  constraint fachada_liquidaciones_horas_check check (horas_totales > 0),
  constraint fachada_liquidaciones_nota_largo_check check (nota is null or char_length(nota) <= 2000),
  constraint fachada_liquidaciones_archivo_largo_check check (
    (archivo_path is null or char_length(archivo_path) <= 500)
    and (archivo_nombre is null or char_length(archivo_nombre) <= 255)
  )
);

comment on table public.fachada_liquidaciones is
  'Liquidación de sueldo de un maestro en un mes: monto y horas totales trabajadas en el mes (valor hora = monto ÷ horas). '
  'PDF en el almacenamiento privado fachadas-liquidaciones. Solo Gerente General y Administrador.';

create trigger fachada_liquidaciones_set_updated_at
  before update on public.fachada_liquidaciones
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Horas del maestro en cada intervención
-- ---------------------------------------------------------------------------
create table public.fachada_liquidacion_horas (
  id uuid primary key default gen_random_uuid(),
  liquidacion_id uuid not null
    references public.fachada_liquidaciones (id) on delete cascade,
  -- restrict: no se borra una intervención con horas sin antes quitarlas.
  intervencion_id uuid not null
    references public.fachada_intervenciones (id) on delete restrict,
  horas numeric(8, 2) not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id),
  constraint fachada_liquidacion_horas_check check (horas > 0),
  constraint fachada_liquidacion_horas_unica unique (liquidacion_id, intervencion_id)
);

comment on table public.fachada_liquidacion_horas is
  'Horas de un maestro en una intervención de Fachadas, según su liquidación del mes. '
  'Monto = horas × (monto de la liquidación ÷ horas totales del mes). Solo Gerente General y Administrador.';

create index fachada_liquidacion_horas_intervencion_idx
  on public.fachada_liquidacion_horas (intervencion_id);

-- ---------------------------------------------------------------------------
-- 4. Copia de la "Remuneración personal" antigua (las tablas antiguas no cambian)
-- ---------------------------------------------------------------------------
insert into public.fachada_maestros (nombre)
select 'Personal Bodetek (remuneración mensual antigua)'
where exists (select 1 from public.fachada_remuneraciones);

insert into public.fachada_liquidaciones
  (maestro_id, mes, monto, horas_totales, nota, remuneracion_antigua_id, created_at, created_by)
select m.id, r.mes, r.monto_total, r.horas_totales, r.nota, r.id, r.created_at, r.created_by
from public.fachada_remuneraciones r
cross join public.fachada_maestros m
where m.nombre = 'Personal Bodetek (remuneración mensual antigua)';

insert into public.fachada_liquidacion_horas (liquidacion_id, intervencion_id, horas, created_at, created_by)
select l.id, h.intervencion_id, h.horas, h.created_at, h.created_by
from public.fachada_remuneracion_horas h
join public.fachada_liquidaciones l on l.remuneracion_antigua_id = h.remuneracion_id;

-- ---------------------------------------------------------------------------
-- 5. Mano de obra escrita a mano, con visibilidad
-- ---------------------------------------------------------------------------
-- Mismas filas que ve cada persona en fachada_intervenciones (rol + ve_fachadas). El monto de las
-- intervenciones de Maestros Bodetek (o sin ejecutor) solo va al Gerente General y al Administrador;
-- a los demás les llega vacío y "oculto". "tiene_monto" solo dice si hay algo escrito (para no marcar el
-- trabajo como "sin costos"), no cuánto.
create function public.fachada_mano_obra_visible()
returns table (intervencion_id uuid, costo_mano_obra integer, oculto boolean, tiene_monto boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    i.id,
    case
      when coalesce(v.ve_todo or i.ejecutado_por = 'proveedor_externo', false) then i.costo_mano_obra
    end,
    not coalesce(v.ve_todo or i.ejecutado_por = 'proveedor_externo', false),
    coalesce(i.costo_mano_obra, 0) > 0
  from public.fachada_intervenciones i
  cross join (select coalesce(public.mi_rol() in ('admin', 'pablo'), false) as ve_todo) v
  where coalesce(public.mi_rol() in ('admin', 'pablo', 'asistente', 'socio', 'cliente'), false)
    and public.ve_fachadas();
$$;

comment on function public.fachada_mano_obra_visible() is
  'Mano de obra escrita a mano por intervención. Maestros Bodetek (o sin ejecutor): monto solo para admin y pablo.';

revoke all on function public.fachada_mano_obra_visible() from public, anon;
grant execute on function public.fachada_mano_obra_visible() to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Permisos (RLS): SOLO admin (Gerente General) y pablo (Administrador), para todo.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['fachada_maestros', 'fachada_liquidaciones', 'fachada_liquidacion_horas']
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
