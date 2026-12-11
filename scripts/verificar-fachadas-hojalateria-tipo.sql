-- =============================================================================
-- FACHADAS · Verificar hojalatería servicio/materiales (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Muestra si el SQL está aplicado y cuántos documentos de hojalatería hay
-- como servicio, como materiales y sin indicar.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261212120000') = 1 as sql_aplicado,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_documentos' and column_name = 'hojalateria_tipo'
  ) as columna_existe,
  (select count(*) from public.fachada_documentos) as documentos,
  (select count(*) from public.fachada_documentos where categoria = 'hojalateria') as documentos_hojalateria,
  (xpath('/row/n/text()', query_to_xml(
    case when exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'fachada_documentos' and column_name = 'hojalateria_tipo'
    )
    then 'select count(*) as n from public.fachada_documentos where hojalateria_tipo = ''materiales'''
    else 'select 0 as n' end, false, true, '')))[1]::text::int as hojalateria_materiales,
  (xpath('/row/n/text()', query_to_xml(
    case when exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'fachada_documentos' and column_name = 'hojalateria_tipo'
    )
    then 'select count(*) as n from public.fachada_documentos where hojalateria_tipo = ''servicio'''
    else 'select 0 as n' end, false, true, '')))[1]::text::int as hojalateria_servicio;
