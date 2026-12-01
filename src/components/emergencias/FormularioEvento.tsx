"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { createClient } from "@/lib/supabase/client";
import { nombreContingencia } from "@/lib/contingencias/nombre";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const eventoSchema = z.object({
  nombre: z.string().min(1, "El nombre es obligatorio"),
  fecha: z.string().min(1, "La fecha es obligatoria"),
});

type EventoFormValues = z.infer<typeof eventoSchema>;

type FormularioEventoProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subtipoId: string;
  /** Nombre de la subcategoría: el nombre del evento se arma solo ("Lluvias · Agosto 2026"). */
  subcategoria?: string;
  /** Nombres de los eventos que ya existen (para no repetir). */
  existentes?: string[];
  onSuccess: (eventoId: string) => void;
};

export function FormularioEvento({
  open,
  onOpenChange,
  subtipoId,
  subcategoria,
  existentes = [],
  onSuccess,
}: FormularioEventoProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  /** Si la persona escribió el nombre a mano, ya no se cambia solo. */
  const [nombreAMano, setNombreAMano] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<EventoFormValues>({
    resolver: zodResolver(eventoSchema),
    defaultValues: { nombre: "", fecha: "" },
  });

  const existentesClave = existentes.join("\n");
  const nombreAuto = (fecha: string) =>
    subcategoria ? nombreContingencia(subcategoria, fecha, existentesClave ? existentesClave.split("\n") : []) : "";

  useEffect(() => {
    if (!open) return;
    const fecha = new Date().toISOString().slice(0, 10);
    reset({ nombre: nombreAuto(fecha), fecha });
    setNombreAMano(false);
    setServerError(null);
    // nombreAuto depende solo de subcategoria y existentesClave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reset, subcategoria, existentesClave]);

  const fechaElegida = useWatch({ control, name: "fecha" });
  useEffect(() => {
    if (!open || !subcategoria || nombreAMano || !fechaElegida) return;
    setValue("nombre", nombreAuto(fechaElegida));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fechaElegida]);

  async function onSubmit(values: EventoFormValues) {
    setServerError(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("eventos")
      .insert({
        subtipo_id: subtipoId,
        nombre: values.nombre.trim(),
        fecha: values.fecha,
      })
      .select("id")
      .single();

    if (error || !data) {
      setServerError(error?.message ?? "No se pudo crear el evento");
      return;
    }
    onOpenChange(false);
    onSuccess(data.id);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nuevo evento</DialogTitle>
          <DialogDescription>
            Un temporal o período de lluvias: agrupa sus filtraciones, gastos, materiales e informe.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="nombre">Nombre *</Label>
            <Input
              id="nombre"
              placeholder={subcategoria ? `${subcategoria} · Agosto 2026` : "Lluvias · Agosto 2026"}
              {...register("nombre", {
                onChange: () => setNombreAMano(true),
              })}
            />
            {subcategoria ? (
              <p className="text-xs text-muted-foreground">
                Se arma solo con la fecha. Si ya hay uno ese mes, lleva el día.
              </p>
            ) : null}
            {errors.nombre ? (
              <p className="text-sm text-destructive">{errors.nombre.message}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fecha">Fecha *</Label>
            <Input id="fecha" type="date" {...register("fecha")} />
            {errors.fecha ? (
              <p className="text-sm text-destructive">{errors.fecha.message}</p>
            ) : null}
          </div>
          {serverError ? (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {serverError}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creando…" : "Crear evento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
