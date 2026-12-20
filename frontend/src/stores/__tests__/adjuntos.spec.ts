import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { clienteApi } from '@/api/cliente'
import { useTiendaAdjuntos } from '@/stores/adjuntos'

vi.mock('@/api/cliente', () => ({
  clienteApi: {
    obtener: vi.fn<(...args: unknown[]) => unknown>(),
    subirArchivo: vi.fn<(...args: unknown[]) => unknown>(),
    eliminar: vi.fn<(...args: unknown[]) => unknown>(),
  },
  ErrorApi: class ErrorApi extends Error {
    traza?: string
  },
}))

describe('useTiendaAdjuntos', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('deduplica llamadas concurrentes a cargarConteos en una única petición', async () => {
    let resolverPeticion: (valor: unknown) => void = () => {}
    vi.mocked(clienteApi.obtener).mockReturnValue(
      new Promise((resolver) => {
        resolverPeticion = resolver
      }),
    )

    const tienda = useTiendaAdjuntos()
    // Simula varios componentes montándose a la vez (p. ej. 93 filas del
    // resumen anual), todos pidiendo los conteos antes de que el primero
    // haya resuelto.
    const peticiones = [tienda.cargarConteos(), tienda.cargarConteos(), tienda.cargarConteos()]

    expect(clienteApi.obtener).toHaveBeenCalledTimes(1)

    resolverPeticion([{ movimiento_id: 1, cantidad: 2 }])
    await Promise.all(peticiones)

    expect(tienda.conteos).toEqual({ 1: 2 })
  })

  it('vuelve a pedir los conteos una vez la petición anterior ha terminado', async () => {
    vi.mocked(clienteApi.obtener).mockResolvedValue([{ movimiento_id: 1, cantidad: 2 }])

    const tienda = useTiendaAdjuntos()
    await tienda.cargarConteos()
    await tienda.cargarConteos()

    expect(clienteApi.obtener).toHaveBeenCalledTimes(2)
  })
})
