<script setup lang="ts">
import { computed, ref } from 'vue'
import { Eye, Pencil, RefreshCw, Tag, Trash2 } from '@lucide/vue'
import type { FilaResumenAnual, Movimiento, OrigenValorMensual, Periodicidad } from '@/api/tipos'
import { claseColorImporte, formatearImporte } from '@/lib/formato'
import { useOrdenacionTabla } from '@/composables/useOrdenacionTabla'
import { useTiendaPrevisiones } from '@/stores/previsiones'
import CabeceraOrdenable from '@/componentes/compartido/CabeceraOrdenable.vue'
import DialogoConfirmarEliminacion from '@/componentes/compartido/DialogoConfirmarEliminacion.vue'
import ModalListaMovimientos from '@/componentes/compartido/ModalListaMovimientos.vue'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/componentes/ui/alert-dialog'
import { Badge } from '@/componentes/ui/badge'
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/componentes/ui/tooltip'

const MESES_CORTOS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
]

const NOMBRE_PERIODICIDAD: Record<Periodicidad, string> = {
  mensual: 'Mensual',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
}

const COLOR_PERIODICIDAD: Record<Periodicidad, string> = {
  mensual: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  trimestral: 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300',
  semestral: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  anual: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
}

const props = withDefaults(
  defineProps<{
    titulo: string
    filas: FilaResumenAnual[]
    totales: string[]
    mensajeVacio: string
    anio: number
    ocultarTitulo?: boolean
    mesDestacado?: number | null
  }>(),
  { ocultarTitulo: false, mesDestacado: null },
)

const emit = defineEmits<{
  editar: [conceptoId: number]
  eliminar: [conceptoId: number]
  'editar-celda': [conceptoId: number, mes: number, importe: string | null]
  'cargar-acumulado-real': [conceptoId: number]
  'movimiento-editado': []
  'cambiar-cancelado': [conceptoId: number, cancelado: boolean]
}>()

const tiendaPrevisiones = useTiendaPrevisiones()
const detalleMovimientos = ref<Record<string, Movimiento[]>>({})

function claveDetalle(conceptoId: number, mes: number): string {
  return `${props.anio}-${conceptoId}-${mes}`
}

async function abrirDetalleMes(conceptoId: number, mes: number): Promise<void> {
  const clave = claveDetalle(conceptoId, mes)
  if (detalleMovimientos.value[clave]) return
  detalleMovimientos.value[clave] = await tiendaPrevisiones.listarMovimientosDeConcepto(
    conceptoId,
    props.anio,
    mes,
  )
}

// Compartido por alActualizarMovimientoDelMes y alActualizarMovimientoDelAnio:
// recategorizar un movimiento puede moverlo a OTRO concepto o mes (distinto
// de la celda, o del año completo, donde se abrió "Ver movimientos"); si esa
// otra celda/año ya se había abierto antes en esta misma sesión, su caché se
// quedaría con datos obsoletos para siempre, porque ni abrirDetalleMes ni
// cargarMovimientosDelAnio vuelven a pedir nada si ya hay algo cacheado. Por
// eso se invalida TODO (ambos cachés), no solo lo que se está editando; el
// resto se volverá a pedir solo, la próxima vez que se abra.
function invalidarCaches(): void {
  detalleMovimientos.value = {}
  movimientosAnuales.value = {}
}

// Al editar un movimiento desde el modal "Ver movimientos" de una celda, se
// avisa al padre para que recargue el resumen anual completo (los importes
// de las celdas).
async function alActualizarMovimientoDelMes(conceptoId: number, mes: number): Promise<void> {
  invalidarCaches()
  const clave = claveDetalle(conceptoId, mes)
  detalleMovimientos.value[clave] = await tiendaPrevisiones.listarMovimientosDeConcepto(
    conceptoId,
    props.anio,
    mes,
  )
  emit('movimiento-editado')
}

const movimientosAnuales = ref<Record<string, Movimiento[]>>({})

function claveAnual(conceptoId: number): string {
  return `${props.anio}-${conceptoId}`
}

// Un concepto no trae del backend "todos sus movimientos del año" en una
// sola llamada: se piden los 12 meses en paralelo y se juntan. Para un uso
// personal el volumen es pequeño, así que no compensa añadir un endpoint
// nuevo solo para esto.
async function obtenerMovimientosDelAnio(conceptoId: number): Promise<Movimiento[]> {
  const porMes = await Promise.all(
    Array.from({ length: 12 }, (_, indice) =>
      tiendaPrevisiones.listarMovimientosDeConcepto(conceptoId, props.anio, indice + 1),
    ),
  )
  return porMes.flat().sort((a, b) => b.fecha_valor.localeCompare(a.fecha_valor))
}

async function cargarMovimientosDelAnio(conceptoId: number): Promise<void> {
  const clave = claveAnual(conceptoId)
  if (movimientosAnuales.value[clave]) return
  movimientosAnuales.value[clave] = await obtenerMovimientosDelAnio(conceptoId)
}

async function alActualizarMovimientoDelAnio(conceptoId: number): Promise<void> {
  invalidarCaches()
  movimientosAnuales.value[claveAnual(conceptoId)] = await obtenerMovimientosDelAnio(conceptoId)
  emit('movimiento-editado')
}

// ObtenerResumenAnual marca como "real" (con importe 0) los meses en los que
// un concepto no mensual no aplica y tampoco hay movimientos: no hay nada
// que inspeccionar ahí, así que el icono de detalle no debe aparecer.
function mostrarDetalleMes(valor: { origen: OrigenValorMensual; importe: string }): boolean {
  if (valor.origen === 'previsto') return false
  if (valor.origen === 'real' && Number(valor.importe) === 0) return false
  return true
}

// Solo dispara la carga perezosa cuando hay algo que cargar (mismo criterio
// que el icono "Ver movimientos"), para no pedir nada al pasar el ratón por
// una celda prevista.
function alPasarElRatonPorImporte(
  conceptoId: number,
  mes: number,
  valor: { origen: OrigenValorMensual; importe: string },
): void {
  if (!mostrarDetalleMes(valor)) return
  abrirDetalleMes(conceptoId, mes)
}

// Con un único movimiento se muestra su comentario, o su descripción si no
// tiene comentario (así el tooltip siempre informa de algo útil en vez de
// quedarse vacío). Con varios movimientos, cada línea lleva su descripción
// por delante para no generar ambigüedad sobre a cuál pertenece, seguida del
// comentario solo si lo tiene.
function comentarioCelda(conceptoId: number, mes: number): string {
  const movimientos = detalleMovimientos.value[claveDetalle(conceptoId, mes)]
  if (!movimientos || movimientos.length === 0) return ''
  if (movimientos.length === 1) return movimientos[0]!.comentario || movimientos[0]!.descripcion
  return movimientos
    .map((m) => (m.comentario ? `${m.descripcion}: ${m.comentario}` : m.descripcion))
    .join('\n')
}

// Media de los meses "en rojo" (mismo criterio que mostrarDetalleMes: real o
// ajustado, excluyendo los meses sin datos reales); null si ningún mes del
// año tiene gasto real, para no dividir por cero.
function mediaMensual(fila: FilaResumenAnual): string | null {
  const valoresConDato = fila.valores.filter(mostrarDetalleMes)
  if (valoresConDato.length === 0) return null
  const suma = valoresConDato.reduce((total, valor) => total + Number(valor.importe), 0)
  return (suma / valoresConDato.length).toFixed(2)
}

// Misma regla que mediaMensual, pero para la fila "Total": se suma, mes a
// mes, el importe confirmado (no previsto) de TODOS los conceptos, y se
// promedia solo entre los meses donde esa suma no es cero.
function mediaMensualTotal(): string | null {
  const sumasPorMes = Array.from({ length: 12 }, (_, indice) => {
    const mes = indice + 1
    return props.filas.reduce((total, fila) => {
      const valor = fila.valores.find((v) => v.mes === mes)
      if (!valor || valor.origen === 'previsto') return total
      return total + Number(valor.importe)
    }, 0)
  })
  const mesesConDato = sumasPorMes.filter((suma) => suma !== 0)
  if (mesesConDato.length === 0) return null
  const total = mesesConDato.reduce((suma, valor) => suma + valor, 0)
  return (total / mesesConDato.length).toFixed(2)
}

function saldoAnual(fila: FilaResumenAnual): string {
  return fila.valores.reduce((suma, valor) => suma + Number(valor.importe), 0).toFixed(2)
}

// A diferencia de saldoAnual (que incluye los meses sin datos rellenados con
// el importe previsto), este solo suma los meses con un valor realmente
// introducido: movimientos reales cargados o ajustes manuales.
function saldoActual(fila: FilaResumenAnual): string {
  return fila.valores
    .filter((valor) => valor.origen !== 'previsto')
    .reduce((suma, valor) => suma + Number(valor.importe), 0)
    .toFixed(2)
}

// Solo "Concepto" es un campo realmente ordenable en este listado: los
// meses son columnas fijas en su orden natural (Ene-Dic), no campos por los
// que tenga sentido reordenar filas.
const { campo, direccion, ordenarPor, filasOrdenadas } = useOrdenacionTabla(
  computed(() => props.filas),
  {
    nombre: (a: FilaResumenAnual, b: FilaResumenAnual) => a.nombre.localeCompare(b.nombre),
  },
)

const celdaEditando = ref<{ conceptoId: number; mes: number } | null>(null)
const valorEdicion = ref('')

function estaEditando(conceptoId: number, mes: number): boolean {
  return celdaEditando.value?.conceptoId === conceptoId && celdaEditando.value?.mes === mes
}

function empezarEdicion(conceptoId: number, mes: number, importeActual: string): void {
  celdaEditando.value = { conceptoId, mes }
  valorEdicion.value = importeActual
}

function confirmarEdicion(): void {
  if (!celdaEditando.value) return
  const { conceptoId, mes } = celdaEditando.value
  const texto = valorEdicion.value.trim()
  emit('editar-celda', conceptoId, mes, texto === '' ? null : texto)
  celdaEditando.value = null
}

function cancelarEdicion(): void {
  celdaEditando.value = null
}

const hoy = new Date()
const anioActual = hoy.getFullYear()
const mesActual = hoy.getMonth() + 1

// Un mes "previsto" cuya fecha todavía no ha llegado es un cargo a futuro
// (distinto de un mes previsto ya pasado, que simplemente no se ha
// conciliado con movimientos reales): se resalta con un fondo propio para
// que se distinga de un vistazo en el resumen anual.
function esMesFuturo(anio: number, mes: number): boolean {
  return anio > anioActual || (anio === anioActual && mes > mesActual)
}

// El mes elegido en "Destacar mes" se marca con un fondo gris en todas sus
// celdas (cuerpo, cabecera y total), independiente del color por origen
// (previsto/real/ajustado), para poder centrarse en ese mes sin perder esas
// otras señales. Con !important porque algunas celdas (p. ej. previsto a
// futuro) ya tienen su propio fondo y este debe imponerse sobre el suyo.
function claseResaltadoMes(mes: number): string {
  return mes === props.mesDestacado ? '!bg-neutral-200 dark:!bg-neutral-700/60' : ''
}

// Los valores "previsto" se muestran atenuados a propósito para distinguirlos
// de los confirmados; no se colorean en verde/rojo para no perder ese matiz.
function claseCelda(origen: OrigenValorMensual, importe: string, mes: number): string {
  const clases = ['p-0', 'text-right', 'tabular-nums', claseResaltadoMes(mes)]
  if (origen === 'previsto') {
    clases.push('text-muted-foreground', 'italic')
    if (esMesFuturo(props.anio, mes)) clases.push('bg-blue-50', 'dark:bg-blue-950/40')
  } else if (origen === 'ajustado') {
    clases.push('border-b-2', 'border-dashed', 'border-amber-500', claseColorImporte(importe))
  } else {
    clases.push(claseColorImporte(importe))
  }
  return clases.filter(Boolean).join(' ')
}

function claseCabeceraMes(mes: number): string {
  return mes === props.mesDestacado ? `${claseResaltadoMes(mes)} font-semibold` : ''
}
</script>

<template>
  <section>
    <h3 v-if="!ocultarTitulo" class="text-lg font-semibold">{{ titulo }}</h3>
    <p v-if="filas.length === 0" class="text-muted-foreground mt-2 text-sm">{{ mensajeVacio }}</p>
    <template v-else>
      <p v-if="!ocultarTitulo" class="text-muted-foreground mt-1 text-sm">
        {{ filas.length }} concepto{{ filas.length === 1 ? '' : 's' }}
      </p>
      <div class="mt-2 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <CabeceraOrdenable
                  :icono="Tag"
                  color-icono="text-violet-500"
                  :activo="campo === 'nombre'"
                  :direccion="direccion"
                  @ordenar="ordenarPor('nombre')"
                  >Concepto</CabeceraOrdenable
                >
              </TableHead>
              <TableHead
                v-for="(mes, indice) in MESES_CORTOS"
                :key="mes"
                :class="`px-1 text-right ${claseCabeceraMes(indice + 1)}`"
                >{{ mes }}</TableHead
              >
              <TableHead class="px-1 text-right whitespace-normal">Media mensual</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow
              v-for="fila in filasOrdenadas"
              :key="fila.concepto_id"
              :class="fila.cancelado ? 'line-through opacity-70' : ''"
            >
              <TableCell>
                <div class="flex w-fit max-w-[220px] items-center gap-2">
                  <TooltipProvider>
                    <Tooltip :delay-duration="300">
                      <TooltipTrigger as-child>
                        <span class="truncate" :title="fila.nombre">{{ fila.nombre }}</span>
                      </TooltipTrigger>
                      <TooltipContent class="flex flex-col gap-0.5">
                        <span
                          class="text-xs tabular-nums whitespace-nowrap"
                          :class="claseColorImporte(saldoAnual(fila))"
                        >
                          Saldo año {{ anio }} (previsto): {{ formatearImporte(saldoAnual(fila)) }}
                        </span>
                        <span
                          class="text-xs tabular-nums whitespace-nowrap"
                          :class="claseColorImporte(saldoActual(fila))"
                        >
                          Saldo año {{ anio }} (actual): {{ formatearImporte(saldoActual(fila)) }}
                        </span>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                  <ModalListaMovimientos
                    :titulo="`${fila.nombre} — ${anio}`"
                    :movimientos="movimientosAnuales[claveAnual(fila.concepto_id)] ?? []"
                    :cargando="movimientosAnuales[claveAnual(fila.concepto_id)] === undefined"
                    @movimiento-actualizado="alActualizarMovimientoDelAnio(fila.concepto_id)"
                  >
                    <template #disparador>
                      <button
                        type="button"
                        :aria-label="`Ver los movimientos de ${fila.nombre} en todo ${anio}`"
                        :title="`Ver los movimientos de ${fila.nombre} en todo ${anio}`"
                        @click="cargarMovimientosDelAnio(fila.concepto_id)"
                      >
                        <Badge
                          :class="COLOR_PERIODICIDAD[fila.periodicidad]"
                          variant="outline"
                          class="shrink-0 cursor-pointer"
                        >
                          {{ NOMBRE_PERIODICIDAD[fila.periodicidad] }}
                        </Badge>
                      </button>
                    </template>
                  </ModalListaMovimientos>
                </div>
                <div class="mt-1 flex items-center gap-1.5">
                  <Checkbox
                    :id="`cancelado-${fila.concepto_id}`"
                    :model-value="fila.cancelado"
                    @update:model-value="
                      (valor) => emit('cambiar-cancelado', fila.concepto_id, valor === true)
                    "
                  />
                  <label
                    :for="`cancelado-${fila.concepto_id}`"
                    class="text-muted-foreground cursor-pointer text-xs"
                    title="Marca este concepto como cancelado solo en este año: se seguirá mostrando, pero tachado. No afecta a otros años."
                  >
                    Cancelado
                  </label>
                </div>
              </TableCell>
              <TableCell
                v-for="valor in fila.valores"
                :key="valor.mes"
                :class="claseCelda(valor.origen, valor.importe, valor.mes)"
              >
                <input
                  v-if="estaEditando(fila.concepto_id, valor.mes)"
                  :value="valorEdicion"
                  type="text"
                  autofocus
                  class="w-full bg-transparent px-1 py-2 text-right outline-none"
                  :aria-label="`Importe de ${MESES_CORTOS[valor.mes - 1]} para ${fila.nombre}`"
                  @input="valorEdicion = ($event.target as HTMLInputElement).value"
                  @keydown.enter="confirmarEdicion()"
                  @keydown.escape="cancelarEdicion()"
                  @blur="confirmarEdicion()"
                />
                <div v-else class="flex items-center justify-end">
                  <TooltipProvider>
                    <Tooltip :delay-duration="300">
                      <TooltipTrigger as-child>
                        <button
                          type="button"
                          class="hover:bg-muted/50 flex-1 px-1 py-2 text-right"
                          @click="empezarEdicion(fila.concepto_id, valor.mes, valor.importe)"
                          @mouseenter="alPasarElRatonPorImporte(fila.concepto_id, valor.mes, valor)"
                          @focus="alPasarElRatonPorImporte(fila.concepto_id, valor.mes, valor)"
                        >
                          {{ formatearImporte(valor.importe) }}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent
                        v-if="comentarioCelda(fila.concepto_id, valor.mes)"
                        class="max-w-xs whitespace-pre-line"
                      >
                        {{ comentarioCelda(fila.concepto_id, valor.mes) }}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                  <ModalListaMovimientos
                    v-if="mostrarDetalleMes(valor)"
                    :titulo="`${fila.nombre} — ${MESES_CORTOS[valor.mes - 1]} ${anio}`"
                    :movimientos="
                      detalleMovimientos[claveDetalle(fila.concepto_id, valor.mes)] ?? []
                    "
                    :cargando="
                      detalleMovimientos[claveDetalle(fila.concepto_id, valor.mes)] === undefined
                    "
                    @movimiento-actualizado="
                      alActualizarMovimientoDelMes(fila.concepto_id, valor.mes)
                    "
                  >
                    <template #disparador>
                      <button
                        type="button"
                        class="text-muted-foreground hover:text-foreground shrink-0 pr-1"
                        :aria-label="`Ver movimientos de ${fila.nombre} en ${MESES_CORTOS[valor.mes - 1]}`"
                        @click="abrirDetalleMes(fila.concepto_id, valor.mes)"
                      >
                        <Eye class="size-3.5" />
                      </button>
                    </template>
                  </ModalListaMovimientos>
                </div>
              </TableCell>
              <TableCell
                class="px-1 text-right tabular-nums"
                :class="mediaMensual(fila) !== null ? claseColorImporte(mediaMensual(fila)!) : ''"
              >
                {{ mediaMensual(fila) !== null ? formatearImporte(mediaMensual(fila)!) : '—' }}
              </TableCell>
              <TableCell class="px-1 text-right whitespace-nowrap">
                <AlertDialog>
                  <AlertDialogTrigger as-child>
                    <Button
                      variant="ghost"
                      size="icon"
                      class="size-7"
                      aria-label="Cargar acumulado real"
                    >
                      <RefreshCw class="size-3.5" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle
                        >¿Cargar acumulado real de "{{ fila.nombre }}"?</AlertDialogTitle
                      >
                      <AlertDialogDescription>
                        Se sobrescribirá con el importe real de los movimientos cualquier mes de
                        {{ anio }} que ya tengas ajustado a mano. Los meses sin movimientos
                        asociados no se modifican.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogAction @click="emit('cargar-acumulado-real', fila.concepto_id)"
                        >Cargar</AlertDialogAction
                      >
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button
                  variant="ghost"
                  size="icon"
                  class="size-7"
                  aria-label="Editar"
                  @click="emit('editar', fila.concepto_id)"
                >
                  <Pencil class="size-3.5" />
                </Button>
                <DialogoConfirmarEliminacion
                  :descripcion="`el concepto previsto ${fila.nombre}`"
                  @confirmar="emit('eliminar', fila.concepto_id)"
                >
                  <template #disparador>
                    <Button
                      variant="ghost"
                      size="icon"
                      class="size-7 text-destructive"
                      aria-label="Eliminar"
                    >
                      <Trash2 class="size-3.5" />
                    </Button>
                  </template>
                </DialogoConfirmarEliminacion>
              </TableCell>
            </TableRow>
            <TableRow class="font-semibold">
              <TableCell>Total</TableCell>
              <TableCell
                v-for="(total, indice) in totales"
                :key="indice"
                class="px-1 text-right tabular-nums"
                :class="`${claseColorImporte(total)} ${claseResaltadoMes(indice + 1)}`"
              >
                {{ formatearImporte(total) }}
              </TableCell>
              <TableCell
                class="px-1 text-right tabular-nums"
                :class="mediaMensualTotal() !== null ? claseColorImporte(mediaMensualTotal()!) : ''"
              >
                {{ mediaMensualTotal() !== null ? formatearImporte(mediaMensualTotal()!) : '—' }}
              </TableCell>
              <TableCell class="px-1"></TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </template>
  </section>
</template>
