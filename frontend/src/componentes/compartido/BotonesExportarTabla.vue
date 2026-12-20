<script setup lang="ts">
import { FileSpreadsheet, FileText } from '@lucide/vue'
import { exportarTablaExcel, exportarTablaPDF } from '@/lib/exportarTabla'
import { formatearMarcaTemporalFichero } from '@/lib/formato'
import { Button } from '@/componentes/ui/button'

// Botones de exportar reutilizables para cualquier tabla de la aplicación:
// reciben ya las columnas y filas a exportar (normalmente las mismas que se
// ven en pantalla) y delegan la generación del fichero en lib/exportarTabla.
const props = withDefaults(
  defineProps<{
    nombreFichero: string
    titulo: string
    columnas: string[]
    filas: (string | number)[][]
    // Si la pantalla tiene un desglose por concepto disponible, captura esa
    // vista como imagen para adjuntarla al Excel (ver ModalListaMovimientos).
    // Ausente o `null` si no hay nada que capturar.
    capturarImagenDesglose?: () => Promise<Blob | null>
    // Mientras las filas todavía se están cargando, para no exportar un
    // fichero incompleto (ver ModalListaMovimientos).
    disabled?: boolean
  }>(),
  { disabled: false },
)

// Nombre + marca temporal, para no sobrescribir exportaciones anteriores
// del mismo listado y saber cuándo se generó cada fichero.
function nombreConMarcaTemporal(): string {
  return `${props.nombreFichero}_${formatearMarcaTemporalFichero()}`
}

async function exportarExcel(): Promise<void> {
  const imagenDesglose = await props.capturarImagenDesglose?.()
  await exportarTablaExcel(
    `${nombreConMarcaTemporal()}.xlsx`,
    props.columnas,
    props.filas,
    imagenDesglose,
  )
}

async function exportarPdf(): Promise<void> {
  await exportarTablaPDF(
    `${nombreConMarcaTemporal()}.pdf`,
    props.titulo,
    props.columnas,
    props.filas,
  )
}
</script>

<template>
  <div class="flex items-center gap-1">
    <Button
      variant="ghost"
      size="icon"
      aria-label="Exportar a Excel"
      title="Exportar a Excel"
      :disabled="disabled"
      @click="exportarExcel"
    >
      <FileSpreadsheet class="size-4 text-green-600 dark:text-green-500" />
    </Button>
    <Button
      variant="ghost"
      size="icon"
      aria-label="Exportar a PDF"
      title="Exportar a PDF"
      :disabled="disabled"
      @click="exportarPdf"
    >
      <FileText class="size-4 text-red-600 dark:text-red-500" />
    </Button>
  </div>
</template>
