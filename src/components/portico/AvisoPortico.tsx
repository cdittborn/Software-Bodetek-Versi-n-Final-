export function AvisoPortico({ faltaSql, error }: { faltaSql: boolean; error: string }) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        {faltaSql
          ? "Falta aplicar en la base el SQL del Pórtico de entrada. Sin eso esta pantalla no puede cargar."
          : `No se pudo cargar el Pórtico de entrada: ${error}`}
      </p>
    </main>
  );
}
