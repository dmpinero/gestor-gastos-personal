import { defineStore } from 'pinia'
import { ref } from 'vue'

import { clienteApi, ErrorApi } from '@/api/cliente'
import type { Adjunto, ConteoAdjuntos } from '@/api/tipos'

export const useTiendaAdjuntos = defineStore('adjuntos', () => {
  const adjuntosPorMovimiento = ref<Record<number, Adjunto[]>>({})
  const conteos = ref<Record<number, number>>({})
  const cargando = ref(false)
  const error = ref<string | null>(null)
  const errorTraza = ref<string | null>(null)

  function _guardarError(motivo: unknown): void {
    error.value = (motivo as Error).message
    errorTraza.value = motivo instanceof ErrorApi ? (motivo.traza ?? null) : null
  }

  // Varios componentes (cada modal de movimientos, cada tabla agrupada...)
  // piden los conteos al montarse, todos a la vez: sin esta deduplicación,
  // abrir una pantalla con muchas filas dispara una petición idéntica por
  // cada una (p. ej. el resumen anual con 93 conceptos), saturando la
  // conexión y ralentizando el resto de peticiones que compitan con ellas.
  let peticionConteosEnCurso: Promise<void> | null = null

  async function cargarConteos(): Promise<void> {
    if (peticionConteosEnCurso) return peticionConteosEnCurso
    error.value = null
    errorTraza.value = null
    peticionConteosEnCurso = (async () => {
      try {
        const resultado = await clienteApi.obtener<ConteoAdjuntos[]>('/adjuntos/conteos')
        conteos.value = Object.fromEntries(resultado.map((c) => [c.movimiento_id, c.cantidad]))
      } catch (motivo) {
        _guardarError(motivo)
      } finally {
        peticionConteosEnCurso = null
      }
    })()
    return peticionConteosEnCurso
  }

  async function cargarDeMovimiento(movimientoId: number): Promise<void> {
    cargando.value = true
    error.value = null
    errorTraza.value = null
    try {
      adjuntosPorMovimiento.value[movimientoId] = await clienteApi.obtener<Adjunto[]>(
        `/adjuntos/movimiento/${movimientoId}`,
      )
    } catch (motivo) {
      _guardarError(motivo)
    } finally {
      cargando.value = false
    }
  }

  async function subir(movimientoId: number, fichero: File): Promise<void> {
    error.value = null
    errorTraza.value = null
    try {
      await clienteApi.subirArchivo<Adjunto>(
        `/adjuntos/movimiento/${movimientoId}`,
        'fichero',
        fichero,
      )
      await Promise.all([cargarDeMovimiento(movimientoId), cargarConteos()])
    } catch (motivo) {
      _guardarError(motivo)
    }
  }

  async function eliminar(id: number, movimientoId: number): Promise<void> {
    error.value = null
    errorTraza.value = null
    try {
      await clienteApi.eliminar(`/adjuntos/${id}`)
      adjuntosPorMovimiento.value[movimientoId] = (
        adjuntosPorMovimiento.value[movimientoId] ?? []
      ).filter((a) => a.id !== id)
      await cargarConteos()
    } catch (motivo) {
      _guardarError(motivo)
    }
  }

  return {
    adjuntosPorMovimiento,
    conteos,
    cargando,
    error,
    errorTraza,
    cargarConteos,
    cargarDeMovimiento,
    subir,
    eliminar,
  }
})
