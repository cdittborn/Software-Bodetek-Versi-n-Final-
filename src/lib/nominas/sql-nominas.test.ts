import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CC, ETAPA, TIPOS, TM } from "@/lib/nominas/logica";
import { CARPETA_NOMINAS } from "@/lib/nominas/rutas";

const leer = (ruta: string) => readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");
const MIG = leer("supabase/migrations/20261222120000_nominas.sql");
const DOWN = leer("supabase/rollback/20261222120000_nominas_down.sql");
const lista = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(", ");

test("SQL nóminas: el deshacer borra todas las tablas y funciones que crea la migración", () => {
  const tablas = [...MIG.matchAll(/^create table public\.(\w+)/gm)].map((m) => m[1]!);
  assert.equal(tablas.length, 12);
  for (const t of tablas) assert.ok(DOWN.includes(`drop table public.${t};`), `falta borrar ${t}`);
  const funciones = [...MIG.matchAll(/^create (?:or replace )?function public\.(\w+)\(/gm)].map((m) => m[1]!);
  for (const f of new Set(funciones)) assert.ok(DOWN.includes(`drop function public.${f}(`), `falta borrar ${f}`);
});

test("SQL nóminas: solo toca tablas nomina_* (no cambia permisos de otros módulos)", () => {
  for (const m of MIG.matchAll(/(?:alter|drop|insert into|update|delete from)\s+(?:table\s+)?public\.(\w+)/gi)) assert.match(m[1]!, /^nomina_/, m[0]);
  assert.ok(!/modulo_permisos/.test(MIG.replace(/--.*$/gm, "")), "no debe tocar modulo_permisos");
  assert.ok(!/grant[^;]*\bto\b[^;]*\banon\b/i.test(MIG), "nada para anon");
});

test("SQL nóminas: valores permitidos iguales a los de la app", () => {
  assert.ok(MIG.includes(`tipo in (${lista(TIPOS)})`), "tipos de documento");
  assert.ok(MIG.includes(`tipo in (${lista(TM)})`), "tipos de movimiento");
  assert.ok(MIG.includes(`cc in ('', ${lista(CC)})`), "centros de costo");
  assert.ok(MIG.includes(`estado in (${lista(Object.keys(ETAPA))})`), "estados de la quincena");
  assert.ok(MIG.includes(`object_key ~ '^${CARPETA_NOMINAS}/`), "carpeta de archivos");
});

test("SQL nóminas: el flujo solo avanza con nomina_flujo y nadie escribe eventos directo", () => {
  assert.ok(!/create policy[^;]*on public\.nomina_eventos[^;]*for (insert|update|delete)/i.test(MIG));
  assert.ok(!/create policy[^;]*on public\.nomina_quincenas[^;]*for (update|delete)/i.test(MIG));
  assert.match(MIG, /create (or replace )?function public\.nomina_flujo\(/);
});
