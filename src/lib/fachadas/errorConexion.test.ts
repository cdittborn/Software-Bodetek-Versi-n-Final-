import { test } from "node:test";
import assert from "node:assert/strict";
import { conReintento, esErrorDeConexion, MENSAJE_SIN_CONEXION, textoError } from "@/lib/fachadas/errorConexion";

test("reconoce los cortes de conexión de cada navegador (y no los errores de datos o permisos)", () => {
  // Así lo devuelve Supabase cuando no llega respuesta (el caso de Pablo en la F-35).
  assert.ok(esErrorDeConexion({ message: "TypeError: Failed to fetch", details: "" }));
  assert.ok(esErrorDeConexion(new TypeError("NetworkError when attempting to fetch resource.")));
  assert.ok(esErrorDeConexion(new TypeError("Load failed")));
  assert.ok(esErrorDeConexion("fetch failed"));
  assert.ok(!esErrorDeConexion({ message: "new row violates row-level security policy", code: "42501" }));
  assert.ok(!esErrorDeConexion(new Error("El nombre de la fachada es obligatorio")));
  assert.ok(!esErrorDeConexion(null));
});

test("mensaje claro solo cuando se cortó la conexión", () => {
  assert.equal(textoError(new Error("TypeError: Failed to fetch"), "x"), MENSAJE_SIN_CONEXION);
  assert.equal(textoError(new Error("No tienes permiso para guardar esto."), "x"), "No tienes permiso para guardar esto.");
  assert.equal(textoError("algo raro", "No se pudo guardar."), "No se pudo guardar.");
});

test("reintento: repite solo si se cortó la conexión, y como máximo 3 veces", async () => {
  const corte = { data: null, error: { message: "TypeError: Failed to fetch" } };
  const ok = { data: [{ id: "f35" }], error: null };

  let n = 0;
  const r1 = await conReintento(async () => (++n < 3 ? corte : ok), { esperaMs: 1 });
  assert.deepEqual([r1, n], [ok, 3], "a la tercera guarda");

  n = 0;
  const r2 = await conReintento(async () => (n++, corte), { esperaMs: 1 });
  assert.deepEqual([r2, n], [corte, 3], "se rinde tras 3 intentos y devuelve el error");

  n = 0;
  const permiso = { data: null, error: { message: "permission denied", code: "42501" } };
  const r3 = await conReintento(async () => (n++, permiso), { esperaMs: 1 });
  assert.deepEqual([r3, n], [permiso, 1], "un error de permisos no se reintenta");

  n = 0;
  const r4 = await conReintento(
    async () => {
      if (++n === 1) throw new TypeError("Failed to fetch");
      return ok;
    },
    { esperaMs: 1 },
  );
  assert.deepEqual([r4, n], [ok, 2], "también si la conexión falla antes de llegar a la base");
  await assert.rejects(conReintento(async () => Promise.reject(new Error("otro")), { esperaMs: 1 }), /otro/);
});
