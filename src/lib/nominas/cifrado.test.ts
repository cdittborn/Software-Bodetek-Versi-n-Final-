import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cifrar, claveConfigurada, descifrar, ultimosDigitos } from "@/lib/nominas/cifrado";

const CLAVE = "clave-de-prueba-larga-123456";

describe("nóminas: cifrado de cuentas", () => {
  it("cifra y descifra; con otra clave no se puede leer", () => {
    const c = cifrar("00-123-45678-9", CLAVE);
    assert.match(c, /^v1:/);
    assert.ok(!c.includes("45678"));
    assert.equal(descifrar(c, CLAVE), "00-123-45678-9");
    assert.equal(descifrar(c, "otra-clave-distinta-123456"), null);
    assert.notEqual(cifrar("00-123-45678-9", CLAVE), c, "cada vez cambia (iv al azar)");
  });
  it("exige una clave de al menos 16 caracteres", () => {
    assert.ok(!claveConfigurada("corta"));
    assert.ok(claveConfigurada(CLAVE));
  });
  it("últimos 4 dígitos", () => {
    assert.equal(ultimosDigitos("00-123-45678-9"), "6789");
  });
});
