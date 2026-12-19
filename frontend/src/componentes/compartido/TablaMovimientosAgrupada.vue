<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import type { Movimiento } from '@/api/tipos'
import { agruparMovimientosPorPartida } from '@/lib/desglosarComentario'
import { formatearImporte, formatearPorcentaje } from '@/lib/formato'
import { agruparMovimientosParaTabla } from '@/lib/movimientosPorCategoria'
import { useTiendaAdjuntos } from '@/stores/adjuntos'
import { useTiendaCategorias } from '@/stores/categorias'
import TablaFilasMovimientos from '@/componentes/compartido/TablaFilasMovimientos.vue'

const props = defineProps<{ movimientos: Movimiento[]; seleccionados?: Set<number> }>()
const emit = defineEmits<{
  editar: [movimiento: Movimiento]
  alternarSeleccion: [ids: number[], marcado: boolean]
}>()

const tiendaAdjuntos = useTiendaAdjuntos()
const tiendaCategorias = useTiendaCategorias()

onMounted(() => {
  if (Object.keys(tiendaAdjuntos.conteos).length === 0) tiendaAdjuntos.cargarConteos()
})

function nombreCategoria(idCategoria: number): string {
  return (
    tiendaCategorias.categorias.find((c) => c.categoria.id === idCategoria)?.categoria.nombre ?? ''
  )
}

function nombreSubcategoria(idSubcategoria: number | null): string {
  if (idSubcategoria === null) return ''
  for (const c of tiendaCategorias.categorias) {
    const sub = c.subcategorias.find((s) => s.id === idSubcategoria)
    if (sub) return sub.nombre
  }
  return ''
}

const grupos = computed(() =>
  agruparMovimientosParaTabla(props.movimientos, nombreCategoria, nombreSubcategoria),
)

// La columna del signo ausente ni se calcula ni se muestra si ningún
// movimiento recibido lo tiene (p. ej. ModalListaMovimientos siempre recibe
// movimientos de un único signo).
const hayGastos = computed(() => props.movimientos.some((m) => Number(m.importe) < 0))
const hayIngresos = computed(() => props.movimientos.some((m) => Number(m.importe) > 0))

// Totales de todos los movimientos recibidos (no solo los del grupo), para
// poder mostrar junto a cada importe el % que esa categoría/subcategoría
// supone sobre el total de gasto o de ingreso.
const totalGastadoGlobal = computed(() =>
  props.movimientos
    .map((m) => Number(m.importe))
    .filter((importe) => importe < 0)
    .reduce((suma, importe) => suma + importe, 0),
)
const totalIngresadoGlobal = computed(() =>
  props.movimientos
    .map((m) => Number(m.importe))
    .filter((importe) => importe > 0)
    .reduce((suma, importe) => suma + importe, 0),
)

function porcentajeGastado(total: number): string | null {
  return formatearPorcentaje(total, totalGastadoGlobal.value)
}

function porcentajeIngresado(total: number): string | null {
  return formatearPorcentaje(total, totalIngresadoGlobal.value)
}

const categoriasAbiertas = ref<Set<number>>(new Set())
const subcategoriasAbiertas = ref<Set<string>>(new Set())

function claveSubcategoria(idCategoria: number, idSubcategoria: number | null): string {
  return `${idCategoria}:${idSubcategoria}`
}

function alternarCategoria(idCategoria: number): void {
  const nuevo = new Set(categoriasAbiertas.value)
  if (nuevo.has(idCategoria)) nuevo.delete(idCategoria)
  else nuevo.add(idCategoria)
  categoriasAbiertas.value = nuevo
}

function alternarSubcategoria(clave: string): void {
  const nuevo = new Set(subcategoriasAbiertas.value)
  if (nuevo.has(clave)) nuevo.delete(clave)
  else nuevo.add(clave)
  subcategoriasAbiertas.value = nuevo
}

const partidasAbiertas = ref<Set<string>>(new Set())

function clavePartida(claveSubcategoria: string, etiqueta: string): string {
  return `${claveSubcategoria}:${etiqueta}`
}

function alternarPartida(clave: string): void {
  const nuevo = new Set(partidasAbiertas.value)
  if (nuevo.has(clave)) nuevo.delete(clave)
  else nuevo.add(clave)
  partidasAbiertas.value = nuevo
}

// Si el comentario de los movimientos de una subcategoría trae un desglose
// reconocible (ver desglosarComentario.ts) y cada movimiento se puede
// asignar a una única partida, se muestra un nivel más para distinguirlas
// (p. ej. "CUOTA ORDINARIA" / "CUOTA EXTRA" dentro de una misma
// subcategoría). Con una sola partida no aporta nada mostrar ese nivel.
function partidasDeSubgrupo(movimientos: Movimiento[]): Map<string, Movimiento[]> | null {
  const partidas = agruparMovimientosPorPartida(movimientos, (m) => m.descripcion)
  return partidas !== null && partidas.size > 1 ? partidas : null
}

function totalGastado(movimientos: Movimiento[]): number {
  return movimientos
    .map((m) => Number(m.importe))
    .filter((importe) => importe < 0)
    .reduce((suma, importe) => suma + importe, 0)
}

function totalIngresado(movimientos: Movimiento[]): number {
  return movimientos
    .map((m) => Number(m.importe))
    .filter((importe) => importe > 0)
    .reduce((suma, importe) => suma + importe, 0)
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <p v-if="grupos.length === 0" class="text-muted-foreground text-sm">No hay movimientos.</p>

    <div
      v-for="grupo in grupos"
      :key="grupo.categoriaId"
      class="shrink-0 overflow-hidden rounded-lg border"
    >
      <button
        type="button"
        class="hover:bg-muted/50 flex w-full items-center gap-3 p-2 text-left"
        :aria-expanded="categoriasAbiertas.has(grupo.categoriaId)"
        @click="alternarCategoria(grupo.categoriaId)"
      >
        <ChevronRight
          class="size-4 shrink-0 transition-transform"
          :class="categoriasAbiertas.has(grupo.categoriaId) ? 'rotate-90' : ''"
        />
        <span class="flex-1 truncate font-medium">{{ grupo.nombre }}</span>
        <span
          v-if="hayGastos"
          class="text-destructive w-28 shrink-0 text-right text-sm tabular-nums"
          >{{ formatearImporte(grupo.totalGastado) }}</span
        >
        <span
          v-if="hayGastos"
          class="text-muted-foreground w-14 shrink-0 text-right text-xs tabular-nums"
          >{{ porcentajeGastado(grupo.totalGastado) }}</span
        >
        <span
          v-if="hayIngresos"
          class="text-success w-28 shrink-0 text-right text-sm tabular-nums dark:text-emerald-500"
          >{{ formatearImporte(grupo.totalIngresado) }}</span
        >
        <span
          v-if="hayIngresos"
          class="text-muted-foreground w-14 shrink-0 text-right text-xs tabular-nums"
          >{{ porcentajeIngresado(grupo.totalIngresado) }}</span
        >
        <span class="text-muted-foreground w-20 shrink-0 text-right text-sm"
          >{{ grupo.numMovimientos }} mov.</span
        >
      </button>

      <div v-if="categoriasAbiertas.has(grupo.categoriaId)" class="border-t pl-6">
        <div
          v-for="sub in grupo.subcategorias"
          :key="claveSubcategoria(grupo.categoriaId, sub.subcategoriaId)"
          class="border-b last:border-b-0"
        >
          <button
            type="button"
            class="hover:bg-muted/50 flex w-full items-center gap-3 p-2 text-left"
            :aria-expanded="
              subcategoriasAbiertas.has(claveSubcategoria(grupo.categoriaId, sub.subcategoriaId))
            "
            @click="alternarSubcategoria(claveSubcategoria(grupo.categoriaId, sub.subcategoriaId))"
          >
            <ChevronRight
              class="size-4 shrink-0 transition-transform"
              :class="
                subcategoriasAbiertas.has(claveSubcategoria(grupo.categoriaId, sub.subcategoriaId))
                  ? 'rotate-90'
                  : ''
              "
            />
            <span class="flex-1 truncate text-sm">{{ sub.nombre }}</span>
            <span
              v-if="hayGastos"
              class="text-destructive w-28 shrink-0 text-right text-sm tabular-nums"
              >{{ formatearImporte(sub.totalGastado) }}</span
            >
            <span
              v-if="hayGastos"
              class="text-muted-foreground w-14 shrink-0 text-right text-xs tabular-nums"
              >{{ porcentajeGastado(sub.totalGastado) }}</span
            >
            <span
              v-if="hayIngresos"
              class="text-success w-28 shrink-0 text-right text-sm tabular-nums dark:text-emerald-500"
              >{{ formatearImporte(sub.totalIngresado) }}</span
            >
            <span
              v-if="hayIngresos"
              class="text-muted-foreground w-14 shrink-0 text-right text-xs tabular-nums"
              >{{ porcentajeIngresado(sub.totalIngresado) }}</span
            >
            <span class="text-muted-foreground w-20 shrink-0 text-right text-sm"
              >{{ sub.movimientos.length }} mov.</span
            >
          </button>

          <template
            v-if="
              subcategoriasAbiertas.has(claveSubcategoria(grupo.categoriaId, sub.subcategoriaId))
            "
          >
            <template v-if="partidasDeSubgrupo(sub.movimientos) === null">
              <TablaFilasMovimientos
                :movimientos="sub.movimientos"
                :seleccionados="seleccionados"
                @editar="emit('editar', $event)"
                @alternar-seleccion="(ids, marcado) => emit('alternarSeleccion', ids, marcado)"
              />
            </template>
            <div v-else class="bg-muted/20 pl-6">
              <div
                v-for="[etiqueta, movimientosPartida] in partidasDeSubgrupo(sub.movimientos)!"
                :key="
                  clavePartida(claveSubcategoria(grupo.categoriaId, sub.subcategoriaId), etiqueta)
                "
                class="border-b last:border-b-0"
              >
                <button
                  type="button"
                  class="hover:bg-muted/50 flex w-full items-center gap-3 p-2 text-left"
                  :aria-expanded="
                    partidasAbiertas.has(
                      clavePartida(
                        claveSubcategoria(grupo.categoriaId, sub.subcategoriaId),
                        etiqueta,
                      ),
                    )
                  "
                  @click="
                    alternarPartida(
                      clavePartida(
                        claveSubcategoria(grupo.categoriaId, sub.subcategoriaId),
                        etiqueta,
                      ),
                    )
                  "
                >
                  <ChevronRight
                    class="size-4 shrink-0 transition-transform"
                    :class="
                      partidasAbiertas.has(
                        clavePartida(
                          claveSubcategoria(grupo.categoriaId, sub.subcategoriaId),
                          etiqueta,
                        ),
                      )
                        ? 'rotate-90'
                        : ''
                    "
                  />
                  <span class="flex-1 truncate text-sm">{{ etiqueta }}</span>
                  <span
                    v-if="hayGastos"
                    class="text-destructive w-28 shrink-0 text-right text-sm tabular-nums"
                    >{{ formatearImporte(totalGastado(movimientosPartida)) }}</span
                  >
                  <span
                    v-if="hayGastos"
                    class="text-muted-foreground w-14 shrink-0 text-right text-xs tabular-nums"
                    >{{ porcentajeGastado(totalGastado(movimientosPartida)) }}</span
                  >
                  <span
                    v-if="hayIngresos"
                    class="text-success w-28 shrink-0 text-right text-sm tabular-nums dark:text-emerald-500"
                    >{{ formatearImporte(totalIngresado(movimientosPartida)) }}</span
                  >
                  <span
                    v-if="hayIngresos"
                    class="text-muted-foreground w-14 shrink-0 text-right text-xs tabular-nums"
                    >{{ porcentajeIngresado(totalIngresado(movimientosPartida)) }}</span
                  >
                  <span class="text-muted-foreground w-20 shrink-0 text-right text-sm"
                    >{{ movimientosPartida.length }} mov.</span
                  >
                </button>

                <TablaFilasMovimientos
                  v-if="
                    partidasAbiertas.has(
                      clavePartida(
                        claveSubcategoria(grupo.categoriaId, sub.subcategoriaId),
                        etiqueta,
                      ),
                    )
                  "
                  :movimientos="movimientosPartida"
                  :seleccionados="seleccionados"
                  @editar="emit('editar', $event)"
                  @alternar-seleccion="(ids, marcado) => emit('alternarSeleccion', ids, marcado)"
                />
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
