<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  CalendarDays,
  Euro,
  FileText,
  Landmark,
  Layers,
  Pencil,
  PieChart,
  Tag,
  Tags,
  Wallet,
} from '@lucide/vue'
import type { Movimiento } from '@/api/tipos'
import { combinarEtiquetasConPrefijoVariable, desglosarComentario } from '@/lib/desglosarComentario'
import { dibujarGraficoCircular } from '@/lib/dibujarGraficoCircular'
import { formatearFecha, formatearImporte } from '@/lib/formato'
import { useOrdenacionTabla } from '@/composables/useOrdenacionTabla'
import { useTiendaAdjuntos } from '@/stores/adjuntos'
import { useTiendaCategorias } from '@/stores/categorias'
import { useTiendaCuentas } from '@/stores/cuentas'
import BotonesExportarTabla from './BotonesExportarTabla.vue'
import CabeceraOrdenable from './CabeceraOrdenable.vue'
import GraficoCircularDistribucion from './GraficoCircularDistribucion.vue'
import IconoAdjuntos from './IconoAdjuntos.vue'
import IconoComentario from './IconoComentario.vue'
import PanelEdicionMovimiento from './PanelEdicionMovimiento.vue'
import TablaMovimientosAgrupada from './TablaMovimientosAgrupada.vue'
import { Button } from '@/componentes/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/componentes/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/componentes/ui/table'

const props = withDefaults(
  defineProps<{
    titulo: string
    movimientos: Movimiento[]
    // Mientras el padre todavía está pidiendo los movimientos (p. ej. los 12
    // meses del año en el resumen anual), `movimientos` ya vale `[]` como
    // valor por defecto: sin esta señal explícita no hay forma de distinguir
    // "todavía no ha llegado nada" de "este concepto no tiene movimientos",
    // y exportar en ese primer caso generaría un Excel vacío o sin el
    // desglose por concepto aunque sí haya datos un instante después.
    cargando?: boolean
  }>(),
  { cargando: false },
)

const emit = defineEmits<{
  'movimiento-actualizado': [movimiento: Movimiento]
}>()

const tiendaAdjuntos = useTiendaAdjuntos()
const tiendaCuentas = useTiendaCuentas()
const tiendaCategorias = useTiendaCategorias()
const panelEdicion = ref<InstanceType<typeof PanelEdicionMovimiento> | null>(null)
const agrupadoPorCategoria = ref(false)
const graficoCircularAbierto = ref(false)

onMounted(() => {
  if (Object.keys(tiendaAdjuntos.conteos).length === 0) tiendaAdjuntos.cargarConteos()
})

function nombreCuenta(id: number): string {
  const cuenta = tiendaCuentas.cuentas.find((c) => c.id === id)
  return cuenta ? (cuenta.alias ?? cuenta.numero_cuenta) : ''
}

function nombreCategoria(id: number): string {
  return tiendaCategorias.categorias.find((c) => c.categoria.id === id)?.categoria.nombre ?? ''
}

function nombreSubcategoria(id: number | null): string {
  if (id === null) return ''
  for (const c of tiendaCategorias.categorias) {
    const sub = c.subcategorias.find((s) => s.id === id)
    if (sub) return sub.nombre
  }
  return ''
}

const { campo, direccion, ordenarPor, filasOrdenadas } = useOrdenacionTabla(
  computed(() => props.movimientos),
  {
    cuenta_id: (a: Movimiento, b: Movimiento) =>
      nombreCuenta(a.cuenta_id).localeCompare(nombreCuenta(b.cuenta_id)),
    fecha_valor: (a: Movimiento, b: Movimiento) => a.fecha_valor.localeCompare(b.fecha_valor),
    descripcion: (a: Movimiento, b: Movimiento) => a.descripcion.localeCompare(b.descripcion),
    categoria_id: (a: Movimiento, b: Movimiento) =>
      nombreCategoria(a.categoria_id).localeCompare(nombreCategoria(b.categoria_id)),
    subcategoria_id: (a: Movimiento, b: Movimiento) =>
      nombreSubcategoria(a.subcategoria_id).localeCompare(nombreSubcategoria(b.subcategoria_id)),
    importe: (a: Movimiento, b: Movimiento) => Number(a.importe) - Number(b.importe),
    saldo: (a: Movimiento, b: Movimiento) => Number(a.saldo) - Number(b.saldo),
  },
)

const COLUMNAS_DETALLE = [
  'Cuenta',
  'Fecha',
  'Descripción',
  'Categoría',
  'Subcategoría',
  'Importe',
  'Saldo',
]

// Los movimientos que recibe esta modal son siempre de un único signo (el
// total gastado o el total ingresado), así que basta sumar el importe en
// valor absoluto por categoría para obtener la distribución a representar.
const distribucionPorCategoria = computed(() => {
  const totales = new Map<number, number>()
  for (const m of props.movimientos) {
    totales.set(m.categoria_id, (totales.get(m.categoria_id) ?? 0) + Math.abs(Number(m.importe)))
  }
  return [...totales.entries()].map(([idCategoria, total]) => ({
    nombre: nombreCategoria(idCategoria) || '(sin categoría)',
    total,
  }))
})

// Alternativa a distribucionPorCategoria: descompone el comentario de cada
// movimiento en sus partidas (ver desglosarComentario.ts), para conceptos
// como la comunidad o el agua donde el desglose real solo vive ahí. Los
// movimientos cuyo comentario no se reconoce se suman bajo su propia
// descripción, igual que ya haría el desglose por categoría con un único
// movimiento.
const distribucionPorDesglose = computed(() => {
  const totales = new Map<string, number>()
  for (const m of props.movimientos) {
    const items = desglosarComentario(m.comentario, m.importe)
    if (items.length > 0) {
      for (const item of items) {
        totales.set(item.etiqueta, (totales.get(item.etiqueta) ?? 0) + item.importe)
      }
    } else {
      totales.set(m.descripcion, (totales.get(m.descripcion) ?? 0) + Math.abs(Number(m.importe)))
    }
  }
  return [...combinarEtiquetasConPrefijoVariable(totales).entries()].map(([nombre, total]) => ({
    nombre,
    total,
  }))
})

const hayDesgloseDisponible = computed(() =>
  props.movimientos.some((m) => desglosarComentario(m.comentario, m.importe).length > 0),
)
const mostrarDesglose = ref(false)

// Para adjuntar al Excel la misma vista que el usuario vería en "Ver
// desglose del comentario", sin que tenga que abrir esa modal primero.
async function capturarImagenDesglose(): Promise<Blob | null> {
  if (props.cargando || !hayDesgloseDisponible.value) return null
  return dibujarGraficoCircular(
    `Desglose por concepto — ${props.titulo}`,
    distribucionPorDesglose.value,
  )
}

const filasParaExportar = computed(() =>
  filasOrdenadas.value.map((m) => [
    nombreCuenta(m.cuenta_id),
    formatearFecha(m.fecha_valor),
    m.descripcion,
    nombreCategoria(m.categoria_id),
    nombreSubcategoria(m.subcategoria_id),
    formatearImporte(m.importe),
    formatearImporte(m.saldo),
  ]),
)
</script>

<template>
  <Dialog>
    <DialogTrigger as-child>
      <slot name="disparador">
        <Button variant="link" class="h-auto shrink-0 p-0 text-xs">Detalles</Button>
      </slot>
    </DialogTrigger>
    <DialogContent class="flex max-h-[85vh] max-w-6xl flex-col">
      <DialogHeader class="shrink-0">
        <div class="flex items-center justify-between gap-4 pr-6">
          <DialogTitle>{{ titulo }}</DialogTitle>
          <div class="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="cargando"
              @click="agrupadoPorCategoria = !agrupadoPorCategoria"
            >
              <Layers class="size-4" />
              {{ agrupadoPorCategoria ? 'Ver todos los movimientos' : 'Agrupar por categoría' }}
            </Button>
            <BotonesExportarTabla
              :nombre-fichero="titulo"
              :titulo="titulo"
              :columnas="COLUMNAS_DETALLE"
              :filas="filasParaExportar"
              :capturar-imagen-desglose="capturarImagenDesglose"
              :disabled="cargando"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Ver distribución por categoría"
              title="Ver distribución por categoría"
              :disabled="cargando"
              @click="graficoCircularAbierto = true"
            >
              <PieChart class="size-4 text-violet-600 dark:text-violet-400" />
            </Button>
          </div>
        </div>
        <DialogDescription>
          <template v-if="cargando">Cargando movimientos…</template>
          <template v-else
            >{{ movimientos.length }} movimiento{{ movimientos.length === 1 ? '' : 's' }}</template
          >
        </DialogDescription>
      </DialogHeader>
      <PanelEdicionMovimiento
        ref="panelEdicion"
        @guardado="emit('movimiento-actualizado', $event)"
      />
      <TablaMovimientosAgrupada
        v-if="agrupadoPorCategoria"
        :movimientos="movimientos"
        class="min-h-0 flex-1 overflow-auto"
        @editar="panelEdicion?.abrirParaEditar"
      />
      <div v-else class="min-h-0 flex-1 overflow-auto">
        <Table class="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead class="w-[12%] whitespace-normal">
                <CabeceraOrdenable
                  :icono="Landmark"
                  color-icono="text-indigo-500"
                  :activo="campo === 'cuenta_id'"
                  :direccion="direccion"
                  @ordenar="ordenarPor('cuenta_id')"
                  >Cuenta</CabeceraOrdenable
                >
              </TableHead>
              <TableHead class="w-[10%] whitespace-normal">
                <CabeceraOrdenable
                  :icono="CalendarDays"
                  color-icono="text-blue-500"
                  :activo="campo === 'fecha_valor'"
                  :direccion="direccion"
                  @ordenar="ordenarPor('fecha_valor')"
                  >Fecha</CabeceraOrdenable
                >
              </TableHead>
              <TableHead class="w-[25%] whitespace-normal">
                <CabeceraOrdenable
                  :icono="FileText"
                  color-icono="text-slate-500"
                  :activo="campo === 'descripcion'"
                  :direccion="direccion"
                  @ordenar="ordenarPor('descripcion')"
                  >Descripción</CabeceraOrdenable
                >
              </TableHead>
              <TableHead class="w-[14%] whitespace-normal">
                <CabeceraOrdenable
                  :icono="Tag"
                  color-icono="text-violet-500"
                  :activo="campo === 'categoria_id'"
                  :direccion="direccion"
                  @ordenar="ordenarPor('categoria_id')"
                  >Categoría</CabeceraOrdenable
                >
              </TableHead>
              <TableHead class="w-[15%] whitespace-normal">
                <CabeceraOrdenable
                  :icono="Tags"
                  color-icono="text-rose-500"
                  :activo="campo === 'subcategoria_id'"
                  :direccion="direccion"
                  @ordenar="ordenarPor('subcategoria_id')"
                  >Subcategoría</CabeceraOrdenable
                >
              </TableHead>
              <TableHead class="w-[8%] text-right whitespace-normal">
                <CabeceraOrdenable
                  :icono="Euro"
                  color-icono="text-amber-500"
                  :activo="campo === 'importe'"
                  :direccion="direccion"
                  @ordenar="ordenarPor('importe')"
                  >Importe</CabeceraOrdenable
                >
              </TableHead>
              <TableHead class="w-[8%] text-right whitespace-normal">
                <CabeceraOrdenable
                  :icono="Wallet"
                  color-icono="text-teal-500"
                  :activo="campo === 'saldo'"
                  :direccion="direccion"
                  @ordenar="ordenarPor('saldo')"
                  >Saldo</CabeceraOrdenable
                >
              </TableHead>
              <TableHead class="w-20"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="movimiento in filasOrdenadas" :key="movimiento.id">
              <TableCell class="truncate" :title="nombreCuenta(movimiento.cuenta_id)">{{
                nombreCuenta(movimiento.cuenta_id)
              }}</TableCell>
              <TableCell>{{ formatearFecha(movimiento.fecha_valor) }}</TableCell>
              <TableCell class="truncate" :title="movimiento.descripcion">
                <div class="flex items-center gap-1.5">
                  <span class="truncate">{{ movimiento.descripcion }}</span>
                  <IconoAdjuntos :movimiento-id="movimiento.id" />
                </div>
              </TableCell>
              <TableCell class="truncate" :title="nombreCategoria(movimiento.categoria_id)">{{
                nombreCategoria(movimiento.categoria_id)
              }}</TableCell>
              <TableCell class="truncate" :title="nombreSubcategoria(movimiento.subcategoria_id)">{{
                nombreSubcategoria(movimiento.subcategoria_id)
              }}</TableCell>
              <TableCell class="text-right tabular-nums">{{
                formatearImporte(movimiento.importe)
              }}</TableCell>
              <TableCell class="text-right tabular-nums">{{
                formatearImporte(movimiento.saldo)
              }}</TableCell>
              <TableCell class="text-right">
                <IconoComentario :comentario="movimiento.comentario" />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Editar"
                  @click="panelEdicion?.abrirParaEditar(movimiento)"
                >
                  <Pencil class="size-4" />
                </Button>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </DialogContent>
  </Dialog>

  <Dialog v-model:open="graficoCircularAbierto">
    <DialogContent class="max-w-3xl">
      <DialogHeader>
        <div class="flex items-center justify-between gap-4 pr-6">
          <DialogTitle>
            {{ mostrarDesglose ? 'Desglose por concepto' : 'Distribución por categoría' }}
            — {{ titulo }}
          </DialogTitle>
          <Button
            v-if="hayDesgloseDisponible"
            type="button"
            variant="outline"
            size="sm"
            @click="mostrarDesglose = !mostrarDesglose"
          >
            {{ mostrarDesglose ? 'Ver por categoría' : 'Ver desglose del comentario' }}
          </Button>
        </div>
        <DialogDescription>
          {{
            mostrarDesglose
              ? 'Partidas detalladas en el comentario de cada movimiento (p. ej. agua fría/caliente, cuota/obras).'
              : `Porcentaje que supone cada categoría sobre el ${titulo.toLowerCase()}.`
          }}
        </DialogDescription>
      </DialogHeader>
      <GraficoCircularDistribucion
        :items="mostrarDesglose ? distribucionPorDesglose : distribucionPorCategoria"
      />
    </DialogContent>
  </Dialog>
</template>
