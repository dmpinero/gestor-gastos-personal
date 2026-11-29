<script setup lang="ts">
import { ChevronRight, PieChart } from '@lucide/vue'
import { computed, ref } from 'vue'
import type { FilaResumenAnual } from '@/api/tipos'
import { claseColorImporte, formatearImporte } from '@/lib/formato'
import { agruparFilasResumenAnualPorCategoria } from '@/lib/resumenAnualPorCategoria'
import { useTiendaCategorias } from '@/stores/categorias'
import GraficoCircularDistribucion from '@/componentes/compartido/GraficoCircularDistribucion.vue'
import TablaResumenAnual from '@/componentes/prevision/TablaResumenAnual.vue'
import { Button } from '@/componentes/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/componentes/ui/dialog'

const props = defineProps<{
  titulo: string
  filas: FilaResumenAnual[]
  mensajeVacio: string
  anio: number
  mesDestacado?: number | null
}>()

const emit = defineEmits<{
  editar: [conceptoId: number]
  eliminar: [conceptoId: number]
  'editar-celda': [conceptoId: number, mes: number, importe: string | null]
  'cargar-acumulado-real': [conceptoId: number]
  'movimiento-editado': []
  'cambiar-cancelado': [conceptoId: number, cancelado: boolean]
}>()

const tiendaCategorias = useTiendaCategorias()

function nombreCategoria(idCategoria: number): string {
  return (
    tiendaCategorias.categorias.find((c) => c.categoria.id === idCategoria)?.categoria.nombre ?? ''
  )
}

const grupos = computed(() => agruparFilasResumenAnualPorCategoria(props.filas, nombreCategoria))

const categoriasAbiertas = ref<Set<number>>(new Set())

function alternarCategoria(idCategoria: number): void {
  const nuevo = new Set(categoriasAbiertas.value)
  if (nuevo.has(idCategoria)) nuevo.delete(idCategoria)
  else nuevo.add(idCategoria)
  categoriasAbiertas.value = nuevo
}

// Solo cuenta los meses con importe real o ajustado (en rojo/color): los
// previstos (en gris, una mera estimación para cuando todavía no hay datos
// reales) no deben inflar ni la media ni el peso de cada concepto.
function totalConfirmadoConcepto(fila: FilaResumenAnual): number {
  return fila.valores
    .filter((valor) => valor.origen !== 'previsto')
    .reduce((suma, valor) => suma + Number(valor.importe), 0)
}

// Total de la categoría contando solo lo confirmado (real/ajustado): el
// que se muestra junto a la media y alimenta el gráfico de distribución,
// para que los tres sean coherentes entre sí. Es distinto de
// grupo.totalAnual (que sí incluye lo previsto) y de grupo.totalesPorMes
// (que alimenta la fila "Total" de la tabla de conceptos expandida,
// igual que en el resto de la aplicación): esos dos no se tocan.
function totalConfirmadoGrupo(filas: FilaResumenAnual[]): number {
  return filas.reduce((suma, fila) => suma + totalConfirmadoConcepto(fila), 0)
}

const hoy = new Date()
const anioActual = hoy.getFullYear()
const mesActual = hoy.getMonth() + 1

// Meses "transcurridos" del año mostrado, para repartir la media solo
// entre los que ya han empezado: un año anterior al actual ya pasó
// entero (12); en el año en curso, tantos como el mes actual (p. ej. 11
// el 29 de noviembre, ya 12 el 1 de diciembre); un año futuro, al no
// haber empezado ninguno, se trata igual que uno ya cerrado (12), al no
// haber una base parcial razonable con la que repartir.
function mesesTranscurridos(anio: number): number {
  return anio === anioActual ? mesActual : 12
}

function mediaAnual(filas: FilaResumenAnual[]): string {
  return (totalConfirmadoGrupo(filas) / mesesTranscurridos(props.anio)).toFixed(2)
}

const grupoParaGrafico = ref<{ nombre: string; filas: FilaResumenAnual[] } | null>(null)

const distribucionGrupo = computed(() => {
  if (!grupoParaGrafico.value) return []
  return grupoParaGrafico.value.filas.map((fila) => ({
    nombre: fila.nombre,
    total: Math.abs(totalConfirmadoConcepto(fila)),
  }))
})
</script>

<template>
  <section>
    <h3 class="text-lg font-semibold">{{ titulo }}</h3>
    <p v-if="filas.length === 0" class="text-muted-foreground mt-2 text-sm">{{ mensajeVacio }}</p>
    <div v-else class="mt-2 flex flex-col gap-2">
      <div
        v-for="grupo in grupos"
        :key="grupo.categoriaId"
        class="overflow-hidden rounded-lg border"
      >
        <div class="hover:bg-muted/50 flex w-full items-center gap-3 p-2">
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-3 text-left"
            :aria-expanded="categoriasAbiertas.has(grupo.categoriaId)"
            @click="alternarCategoria(grupo.categoriaId)"
          >
            <ChevronRight
              class="size-4 shrink-0 transition-transform"
              :class="categoriasAbiertas.has(grupo.categoriaId) ? 'rotate-90' : ''"
            />
            <span class="flex-1 truncate font-medium">{{ grupo.nombre }}</span>
            <span
              class="w-28 shrink-0 text-right text-sm tabular-nums"
              :class="claseColorImporte(totalConfirmadoGrupo(grupo.filas))"
              :title="`Total ${anio} (solo real/ajustado)`"
              >{{ formatearImporte(totalConfirmadoGrupo(grupo.filas)) }}</span
            >
            <span
              class="text-muted-foreground w-28 shrink-0 text-right text-sm tabular-nums"
              :title="`Media mensual ${anio}`"
              >{{ formatearImporte(mediaAnual(grupo.filas)) }}/mes</span
            >
            <span class="text-muted-foreground w-24 shrink-0 text-right text-sm"
              >{{ grupo.filas.length }} concepto{{ grupo.filas.length === 1 ? '' : 's' }}</span
            >
          </button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Ver distribución de conceptos"
            title="Ver distribución de conceptos"
            @click="grupoParaGrafico = { nombre: grupo.nombre, filas: grupo.filas }"
          >
            <PieChart class="size-4 text-violet-600 dark:text-violet-400" />
          </Button>
        </div>

        <div v-if="categoriasAbiertas.has(grupo.categoriaId)" class="border-t p-2">
          <TablaResumenAnual
            :titulo="grupo.nombre"
            :filas="grupo.filas"
            :totales="grupo.totalesPorMes"
            :anio="anio"
            :mes-destacado="mesDestacado"
            mensaje-vacio=""
            ocultar-titulo
            @editar="emit('editar', $event)"
            @eliminar="emit('eliminar', $event)"
            @editar-celda="
              (conceptoId, mes, importe) => emit('editar-celda', conceptoId, mes, importe)
            "
            @cargar-acumulado-real="emit('cargar-acumulado-real', $event)"
            @movimiento-editado="emit('movimiento-editado')"
            @cambiar-cancelado="
              (conceptoId, cancelado) => emit('cambiar-cancelado', conceptoId, cancelado)
            "
          />
        </div>
      </div>
    </div>

    <Dialog
      :open="grupoParaGrafico !== null"
      @update:open="(abierto) => !abierto && (grupoParaGrafico = null)"
    >
      <DialogContent class="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Distribución de conceptos — {{ grupoParaGrafico?.nombre }}</DialogTitle>
          <DialogDescription>
            Peso de cada concepto sobre el total anual de {{ anio }} de esta categoría.
          </DialogDescription>
        </DialogHeader>
        <GraficoCircularDistribucion :items="distribucionGrupo" />
      </DialogContent>
    </Dialog>
  </section>
</template>
