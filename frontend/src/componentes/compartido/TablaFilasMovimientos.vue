<script setup lang="ts">
import { Pencil } from '@lucide/vue'
import type { Movimiento } from '@/api/tipos'
import {
  claseColorImporte,
  claseFondoImporte,
  formatearFecha,
  formatearImporte,
} from '@/lib/formato'
import { useTiendaCuentas } from '@/stores/cuentas'
import BotonCopiarImporte from './BotonCopiarImporte.vue'
import IconoAdjuntos from './IconoAdjuntos.vue'
import IconoComentario from './IconoComentario.vue'
import IconoOrigenPdf from './IconoOrigenPdf.vue'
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

const tiendaCuentas = useTiendaCuentas()

function nombreCuenta(idCuenta: number): string {
  const cuenta = tiendaCuentas.cuentas.find((c) => c.id === idCuenta)
  return cuenta ? (cuenta.alias ?? cuenta.numero_cuenta) : ''
}

function todosSeleccionados(): boolean {
  return (
    props.movimientos.length > 0 && props.movimientos.every((m) => props.seleccionados?.has(m.id))
  )
}
</script>

<template>
  <Table class="table-fixed">
    <TableHeader>
      <TableRow>
        <TableHead v-if="seleccionados" class="w-9">
          <Checkbox
            :model-value="todosSeleccionados()"
            aria-label="Seleccionar todos los movimientos"
            @update:model-value="
              (valor) =>
                emit(
                  'alternarSeleccion',
                  movimientos.map((m) => m.id),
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
        <TableHead class="w-20"></TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      <TableRow
        v-for="movimiento in movimientos"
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
        <TableCell class="text-right tabular-nums" :class="claseColorImporte(movimiento.importe)">
          <div class="flex items-center justify-end gap-1.5">
            <BotonCopiarImporte :valor="movimiento.importe" />
            <span>{{ formatearImporte(movimiento.importe) }}</span>
          </div>
        </TableCell>
        <TableCell class="text-right tabular-nums">{{
          formatearImporte(movimiento.saldo)
        }}</TableCell>
        <TableCell class="text-right">
          <IconoComentario :comentario="movimiento.comentario" />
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
</template>
