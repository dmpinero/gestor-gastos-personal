<script setup lang="ts">
import { Pencil, Search } from '@lucide/vue'
import { computed, ref } from 'vue'
import type { Movimiento } from '@/api/tipos'
import { clienteApi } from '@/api/cliente'
import { useBusquedaTabla } from '@/composables/useBusquedaTabla'
import { claseColorImporte, formatearFecha, formatearImporte } from '@/lib/formato'
import { useTiendaCategorias } from '@/stores/categorias'
import { useTiendaCuentas } from '@/stores/cuentas'
import IconoComentario from '@/componentes/compartido/IconoComentario.vue'
import PanelEdicionMovimiento from '@/componentes/compartido/PanelEdicionMovimiento.vue'
import { Button } from '@/componentes/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/componentes/ui/dialog'
import { Input } from '@/componentes/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/componentes/ui/table'

const LIMITE_RESULTADOS = 100

const tiendaCuentas = useTiendaCuentas()
const tiendaCategorias = useTiendaCategorias()

const abierto = ref(false)
const cargando = ref(false)
const cargado = ref(false)
const todosLosMovimientos = ref<Movimiento[]>([])
const panelEdicion = ref<InstanceType<typeof PanelEdicionMovimiento> | null>(null)

function nombreCuenta(idCuenta: number): string {
  const cuenta = tiendaCuentas.cuentas.find((c) => c.id === idCuenta)
  return cuenta ? (cuenta.alias ?? cuenta.numero_cuenta) : ''
}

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

// Se carga una sola vez por sesión, la primera vez que se abre el buscador
// (no comparte la tienda de movimientos con las demás pantallas: esas la
// sobrescriben según su propio filtro de cuenta/categoría, y aquí hace
// falta siempre el conjunto completo de todas las cuentas).
async function cargarTodo(): Promise<void> {
  if (cargado.value || cargando.value) return
  cargando.value = true
  try {
    const resultados = await Promise.all(
      tiendaCuentas.cuentas.map((cuenta) =>
        clienteApi.obtener<Movimiento[]>(`/movimientos?cuenta_id=${cuenta.id}`),
      ),
    )
    todosLosMovimientos.value = resultados.flat()
    cargado.value = true
  } finally {
    cargando.value = false
  }
}

function alAbrir(valor: boolean): void {
  abierto.value = valor
  if (valor) cargarTodo()
}

const { busqueda, filasFiltradas } = useBusquedaTabla(todosLosMovimientos, (m) => [
  m.descripcion,
  m.comentario,
  nombreCuenta(m.cuenta_id),
  nombreCategoria(m.categoria_id),
  nombreSubcategoria(m.subcategoria_id),
  formatearFecha(m.fecha_valor),
  m.importe,
  m.saldo,
])

const resultadosOrdenados = computed(() =>
  [...filasFiltradas.value].sort((a, b) => b.fecha_valor.localeCompare(a.fecha_valor)),
)
const resultadosMostrados = computed(() => resultadosOrdenados.value.slice(0, LIMITE_RESULTADOS))

function alGuardar(movimiento: Movimiento): void {
  const indice = todosLosMovimientos.value.findIndex((m) => m.id === movimiento.id)
  if (indice !== -1) todosLosMovimientos.value[indice] = movimiento
}
</script>

<template>
  <Dialog :open="abierto" @update:open="alAbrir">
    <DialogTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Buscar en toda la aplicación"
        title="Buscar en toda la aplicación"
        data-tour="buscador-global"
      >
        <Search class="size-4" />
      </Button>
    </DialogTrigger>
    <DialogContent class="flex max-h-[85vh] max-w-4xl flex-col">
      <DialogHeader class="shrink-0">
        <DialogTitle>Buscar movimientos</DialogTitle>
        <DialogDescription>
          Busca en todas las cuentas por descripción, comentario, categoría, subcategoría, cuenta,
          fecha o importe.
        </DialogDescription>
      </DialogHeader>
      <Input v-model="busqueda" placeholder="Escribe para buscar…" autofocus class="shrink-0" />

      <p v-if="cargando" class="text-muted-foreground shrink-0 text-sm">Cargando movimientos…</p>
      <template v-else>
        <p v-if="!busqueda.trim()" class="text-muted-foreground shrink-0 text-sm">
          Escribe algo para buscar entre {{ todosLosMovimientos.length }} movimientos de todas las
          cuentas.
        </p>
        <template v-else>
          <p class="text-muted-foreground shrink-0 text-sm">
            {{ resultadosOrdenados.length }}
            resultado{{ resultadosOrdenados.length === 1 ? '' : 's' }}
            <span v-if="resultadosOrdenados.length > LIMITE_RESULTADOS"
              >(mostrando los primeros {{ LIMITE_RESULTADOS }})</span
            >
          </p>
          <div class="min-h-0 flex-1 overflow-auto">
            <Table class="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead class="w-[10%] whitespace-normal">Fecha</TableHead>
                  <TableHead class="w-[13%] whitespace-normal">Cuenta</TableHead>
                  <TableHead class="w-[27%] whitespace-normal">Descripción</TableHead>
                  <TableHead class="w-[15%] whitespace-normal">Categoría</TableHead>
                  <TableHead class="w-[15%] whitespace-normal">Subcategoría</TableHead>
                  <TableHead class="w-[11%] text-right whitespace-normal">Importe</TableHead>
                  <TableHead class="w-9"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="movimiento in resultadosMostrados" :key="movimiento.id">
                  <TableCell>{{ formatearFecha(movimiento.fecha_valor) }}</TableCell>
                  <TableCell class="truncate" :title="nombreCuenta(movimiento.cuenta_id)">{{
                    nombreCuenta(movimiento.cuenta_id)
                  }}</TableCell>
                  <TableCell class="truncate" :title="movimiento.descripcion">{{
                    movimiento.descripcion
                  }}</TableCell>
                  <TableCell class="truncate" :title="nombreCategoria(movimiento.categoria_id)">{{
                    nombreCategoria(movimiento.categoria_id)
                  }}</TableCell>
                  <TableCell
                    class="truncate"
                    :title="nombreSubcategoria(movimiento.subcategoria_id)"
                    >{{ nombreSubcategoria(movimiento.subcategoria_id) }}</TableCell
                  >
                  <TableCell
                    class="text-right tabular-nums"
                    :class="claseColorImporte(movimiento.importe)"
                    >{{ formatearImporte(movimiento.importe) }}</TableCell
                  >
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
                <TableRow v-if="resultadosOrdenados.length === 0">
                  <TableCell colspan="7" class="text-muted-foreground text-center"
                    >Sin resultados.</TableCell
                  >
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </template>
      </template>

      <PanelEdicionMovimiento ref="panelEdicion" @guardado="alGuardar" />
    </DialogContent>
  </Dialog>
</template>
