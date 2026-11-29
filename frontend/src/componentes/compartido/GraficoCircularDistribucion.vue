<script setup lang="ts">
import { computed } from 'vue'
import { formatearImporte, formatearPorcentaje } from '@/lib/formato'

export interface ItemDistribucion {
  nombre: string
  total: number
}

const props = defineProps<{ items: ItemDistribucion[] }>()

// Mismos elementos geométricos que el gráfico circular de GraficoEvolucion.vue
// (no se extrae a un helper compartido: cada gráfico de este proyecto
// resuelve su propia geometría, igual que GraficoComparativoEvolucion.vue).
const RADIO_CIRCULO = 60
const CENTRO_CIRCULO = 64

function coordenadasEnCirculo(anguloGrados: number): { x: number; y: number } {
  const rad = (anguloGrados * Math.PI) / 180
  return {
    x: CENTRO_CIRCULO + RADIO_CIRCULO * Math.sin(rad),
    y: CENTRO_CIRCULO - RADIO_CIRCULO * Math.cos(rad),
  }
}

function trazoSector(anguloInicio: number, anguloFin: number): string {
  const inicio = coordenadasEnCirculo(anguloInicio)
  const fin = coordenadasEnCirculo(anguloFin)
  const arcoGrande = anguloFin - anguloInicio > 180 ? 1 : 0
  return `M ${CENTRO_CIRCULO} ${CENTRO_CIRCULO} L ${inicio.x} ${inicio.y} A ${RADIO_CIRCULO} ${RADIO_CIRCULO} 0 ${arcoGrande} 1 ${fin.x} ${fin.y} Z`
}

// Una categoría por color, repartidos uniformemente en el círculo de tono
// (HSL): no depende de que las categorías tengan un color asignado en el
// modelo de datos (no lo tienen) y escala a cualquier número de categorías.
function colorPorIndice(indice: number, total: number): string {
  const matiz = Math.round((indice * 360) / Math.max(1, total))
  return `hsl(${matiz}, 65%, 55%)`
}

const itemsOrdenados = computed(() =>
  [...props.items].filter((item) => item.total > 0).sort((a, b) => b.total - a.total),
)

const totalGeneral = computed(() =>
  itemsOrdenados.value.reduce((suma, item) => suma + item.total, 0),
)

// Una sola categoría se dibuja como círculo completo aparte (un arco de 360°
// degenera: su punto de inicio y de fin coinciden).
const sectores = computed(() => {
  if (totalGeneral.value <= 0 || itemsOrdenados.value.length < 2) return []
  let anguloAcumulado = 0
  return itemsOrdenados.value.map((item, indice) => {
    const anguloInicio = anguloAcumulado
    const anguloFin = anguloAcumulado + (item.total / totalGeneral.value) * 360
    anguloAcumulado = anguloFin
    return {
      ...item,
      trazo: trazoSector(anguloInicio, anguloFin),
      color: colorPorIndice(indice, itemsOrdenados.value.length),
    }
  })
})

const descripcionAccesible = computed(() =>
  itemsOrdenados.value.map((item) => `${item.nombre}: ${formatearImporte(item.total)}`).join(', '),
)
</script>

<template>
  <div v-if="itemsOrdenados.length > 0" class="flex flex-wrap items-center gap-6">
    <svg
      viewBox="0 0 128 128"
      width="160"
      height="160"
      role="img"
      class="shrink-0"
      :aria-label="`Distribución por categoría: ${descripcionAccesible}`"
    >
      <circle
        v-if="itemsOrdenados.length === 1"
        :cx="CENTRO_CIRCULO"
        :cy="CENTRO_CIRCULO"
        :r="RADIO_CIRCULO"
        :fill="colorPorIndice(0, 1)"
      />
      <path
        v-for="sector in sectores"
        :key="sector.nombre"
        :d="sector.trazo"
        :fill="sector.color"
      />
    </svg>
    <ul class="flex min-w-0 flex-1 flex-col gap-1.5">
      <li
        v-for="(item, indice) in itemsOrdenados"
        :key="item.nombre"
        class="flex min-w-0 items-center gap-2 text-sm"
      >
        <span
          class="size-2.5 shrink-0 rounded-full"
          :style="{ backgroundColor: colorPorIndice(indice, itemsOrdenados.length) }"
        />
        <span class="flex-1 truncate">{{ item.nombre }}</span>
        <span class="text-muted-foreground shrink-0 tabular-nums">{{
          formatearImporte(item.total)
        }}</span>
        <span class="text-muted-foreground w-12 shrink-0 text-right tabular-nums">{{
          formatearPorcentaje(item.total, totalGeneral)
        }}</span>
      </li>
    </ul>
  </div>
  <p v-else class="text-muted-foreground text-sm">No hay datos para mostrar.</p>
</template>
