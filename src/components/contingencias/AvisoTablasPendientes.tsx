/** Se muestra mientras la migración de Contingencias no esté aplicada en la base. */
export function AvisoTablasPendientes() {
  return (
    <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      Las tablas de Contingencias todavía no existen en la base de datos. Cuando se aplique la
      migración se podrán crear contingencias y registrar gastos.
    </p>
  );
}
