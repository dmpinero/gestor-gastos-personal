<script setup lang="ts">
import { ChevronRight, Pencil } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import type { Movimiento } from '@/api/tipos'
import {
  claseColorImporte,
  claseFondoImporte,
  formatearFecha,
  formatearImporte,
  formatearPorcentaje,
} from '@/lib/formato'
import { agruparMovimientosParaTabla } from '@/lib/movimientosPorCategoria'
import { useTiendaAdjuntos } from '@/stores/adjuntos'
import { useTiendaCategorias } from '@/stores/categorias'
import { useTiendaCuentas } from '@/stores/cuentas'
import BotonCopiarImporte from '@/componentes/compartido/BotonCopiarImporte.vue'
import IconoAdjuntos from '@/componentes/compartido/IconoAdjuntos.vue'
import IconoOrigenPdf from '@/componentes/compartido/IconoOrigenPdf.vue'
import { Button } from '@/componentes/ui/button'
import { Checkbox } from '@/componentes/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/componentes/ui/table'

const props = defineProps<{ movimientos: Movimiento[]; seleccionados?: Set<number> }>()
const emit = defineEmits<{
  editar: [movimiento: Movimiento]
  alternarSeleccion: [ids: number[], marcado: boolean]
}>()

const tiendaAdjuntos = useTiendaAdjuntos()
const tiendaCategorias = useTiendaCategorias()
const tiendaCuentas = useTiendaCuentas()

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

function nombreCuenta(idCuenta: number): string {
  const cuenta = tiendaCuentas.cuentas.find((c) => c.id === idCuenta)
  return cuenta ? (cuenta.alias ?? cuenta.numero_cuenta) : ''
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

function todosSeleccionadosEnSubcategoria(movimientos: Movimiento[]): boolean {
  return movimientos.length > 0 && movimientos.every((m) => props.seleccionados?.has(m.id))
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <p v-if="grupos.length === 0" class="text-muted-foreground text-sm">No hay movimientos.</p>

    <div v-for="grupo in grupos" :key="grupo.categoriaId" class="overflow-hidden rounded-lg border">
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

          <div
            v-if="
              subcategoriasAbiertas.has(claveSubcategoria(grupo.categoriaId, sub.subcategoriaId))
            "
            class="max-h-96 overflow-y-auto"
          >
            <Table class="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead v-if="seleccionados" class="w-9">
                    <Checkbox
                      :model-value="todosSeleccionadosEnSubcategoria(sub.movimientos)"
                      aria-label="Seleccionar todos los movimientos de esta subcategoría"
                      @update:model-value="
                        (valor) =>
                          emit(
                            'alternarSeleccion',
                            sub.movimientos.map((m) => m.id),
                            valor === true,
                          )
                      "
                    />
                  </TableHead>
                  <TableHead class="w-[12%] whitespace-normal">Fecha</TableHead>
                  <TableHead class="w-[14%] whitespace-normal">Cuenta</TableHead>
                  <TableHead class="w-[34%] whitespace-normal">Descripción</TableHead>
                  <TableHead class="w-[15%] text-right whitespace-normal">Importe</TableHead>
                  <TableHead class="w-[13%] text-right whitespace-normal">Saldo</TableHead>
                  <TableHead class="w-9"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow
                  v-for="movimiento in sub.movimientos"
                  :key="movimiento.id"
                  :class="claseFondoImporte(movimiento.importe)"
                >
                  <TableCell v-if="seleccionados">
                    <Checkbox
                      :model-value="seleccionados.has(movimiento.id)"
                      :aria-label="`Seleccionar el movimiento ${movimiento.descripcion}`"
                      @update:model-value="
                        (valor) => emit('alternarSeleccion', [movimiento.id], valor === true)
                      "
                    />
                  </TableCell>
                  <TableCell>{{ formatearFecha(movimiento.fecha_valor) }}</TableCell>
                  <TableCell class="truncate" :title="nombreCuenta(movimiento.cuenta_id)">{{
                    nombreCuenta(movimiento.cuenta_id)
                  }}</TableCell>
                  <TableCell class="truncate" :title="movimiento.descripcion">
                    <div class="flex items-center gap-1.5">
                      <IconoOrigenPdf :origen="movimiento.origen" />
                      <span class="truncate">{{ movimiento.descripcion }}</span>
                      <IconoAdjuntos :movimiento-id="movimiento.id" />
                    </div>
                  </TableCell>
                  <TableCell
                    class="text-right tabular-nums"
                    :class="claseColorImporte(movimiento.importe)"
                  >
                    <div class="flex items-center justify-end gap-1.5">
                      <BotonCopiarImporte :valor="movimiento.importe" />
                      <span>{{ formatearImporte(movimiento.importe) }}</span>
                    </div>
                  </TableCell>
                  <TableCell class="text-right tabular-nums">{{
                    formatearImporte(movimiento.saldo)
                  }}</TableCell>
                  <TableCell class="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Editar"
                      @click="emit('editar', movimiento)"
                    >
                      <Pencil class="size-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
