-- =============================================================================
-- FACHADAS · Verificar la nota en los documentos (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Muestra si la columna existe, cuántos documentos hay y cuántos tienen nota.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261210120000') = 1
    as sql_aplicado,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_documentos' and column_name = 'nota'
  ) as columna_nota_existe,
  (select count(*) from public.fachada_documentos) as documentos,
  (xpath('/row/n/text()', query_to_xml(
    case when exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'fachada_documentos' and column_name = 'nota'
    )
    then 'select count(*) as n from public.fachada_documentos where nota is not null'
    else 'select 0 as n' end, false, true, '')))[1]::text::int as documentos_con_nota;
