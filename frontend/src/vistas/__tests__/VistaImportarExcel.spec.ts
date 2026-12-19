import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Config } from 'driver.js'

import { clienteApi } from '@/api/cliente'
import type { ResultadoFactura } from '@/api/tipos'
import { useTourGuiado } from '@/composables/useTourGuiado'
import VistaImportarExcel from '../VistaImportarExcel.vue'

vi.mock('@/api/cliente', () => ({
  clienteApi: {
    obtener: vi.fn<(...args: unknown[]) => unknown>(),
    subirArchivos: vi.fn<(...args: unknown[]) => unknown>(),
    descargar: vi.fn<(...args: unknown[]) => unknown>(),
  },
  ErrorApi: class ErrorApi extends Error {},
}))

function ficheroPdf(nombre: string): File {
  return new File(['contenido'], nombre, { type: 'application/pdf' })
}

const { driverMock } = vi.hoisted(() => {
  const driverMock = vi.fn<(config: Config) => { drive: () => void; destroy: () => void }>(() => ({
    drive: vi.fn<() => void>(),
    destroy: vi.fn<() => void>(),
  }))
  return { driverMock }
})
vi.mock('driver.js', () => ({ driver: driverMock }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'importar' }),
  useRouter: () => ({ push: vi.fn<(ruta: string) => void>() }),
}))

describe('VistaImportarExcel — tour guiado', () => {
  beforeEach(() => {
    driverMock.mockClear()
    vi.mocked(clienteApi.obtener).mockResolvedValue([])
  })

  it('el tour recorre el bloque de importar movimientos y el de conceptos previstos', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const contenedor = mount(VistaImportarExcel, { global: { plugins: [pinia] } })
    await contenedor.vm.$nextTick()

    useTourGuiado().iniciar()

    const config = driverMock.mock.calls[0]?.[0]
    expect(config?.steps?.map((paso) => paso.element)).toEqual([
      '[data-tour="nav-importar"]',
      '[data-tour="importar-movimientos"]',
      '[data-tour="importar-conceptos"]',
      '[data-tour="adjuntar-facturas"]',
      '[data-tour="buscador-global"]',
      '[data-tour="conmutador-tema"]',
      '[data-tour="boton-manual-usuario"]',
    ])
    contenedor.unmount()
  })
})

describe('VistaImportarExcel — adjuntar facturas', () => {
  beforeEach(() => {
    vi.mocked(clienteApi.obtener).mockResolvedValue([])
  })

  function montar() {
    const pinia = createPinia()
    setActivePinia(pinia)
    return mount(VistaImportarExcel, { global: { plugins: [pinia] } })
  }

  it('muestra el resultado de cada fichero tras adjuntar', async () => {
    const resultados: ResultadoFactura[] = [
      { nombre_fichero: 'diciembre.pdf', estado: 'asociada', movimiento_id: 42, adjunto_id: 7 },
      {
        nombre_fichero: 'rara.pdf',
        estado: 'no_reconocida',
        movimiento_id: null,
        adjunto_id: null,
      },
    ]
    vi.mocked(clienteApi.subirArchivos).mockResolvedValue(resultados)
    const contenedor = montar()
    await contenedor.vm.$nextTick()

    const zona = contenedor.find('[data-tour="adjuntar-facturas"] input[type="file"]')
    Object.defineProperty(zona.element, 'files', {
      value: [ficheroPdf('diciembre.pdf'), ficheroPdf('rara.pdf')],
    })
    await zona.trigger('change')
    await contenedor.find('[data-tour="adjuntar-facturas"] form').trigger('submit')
    await contenedor.vm.$nextTick()

    expect(clienteApi.subirArchivos).toHaveBeenCalledWith(
      '/adjuntos/facturas',
      'ficheros',
      expect.arrayContaining([expect.any(File)]),
    )
    const texto = contenedor.find('[data-test="resultado-adjuntar-facturas"]').text()
    expect(texto).toContain('diciembre.pdf: asociada al movimiento Nº 42')
    expect(texto).toContain('rara.pdf: PDF no reconocido como factura soportada')
    contenedor.unmount()
  })

  it('pulsar un resultado asociado abre el PDF en el visor modal', async () => {
    const resultados: ResultadoFactura[] = [
      { nombre_fichero: 'diciembre.pdf', estado: 'asociada', movimiento_id: 42, adjunto_id: 7 },
    ]
    vi.mocked(clienteApi.subirArchivos).mockResolvedValue(resultados)
    vi.mocked(clienteApi.descargar).mockResolvedValue(new Blob(['contenido']))
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn<(blob: Blob) => string>().mockReturnValue('blob:mock-url'),
      revokeObjectURL: vi.fn<(url: string) => void>(),
    })
    const pinia = createPinia()
    setActivePinia(pinia)
    const contenedor = mount(VistaImportarExcel, {
      global: { plugins: [pinia] },
      attachTo: document.body,
    })
    await contenedor.vm.$nextTick()

    const zona = contenedor.find('[data-tour="adjuntar-facturas"] input[type="file"]')
    Object.defineProperty(zona.element, 'files', { value: [ficheroPdf('diciembre.pdf')] })
    await zona.trigger('change')
    await contenedor.find('[data-tour="adjuntar-facturas"] form').trigger('submit')
    await contenedor.vm.$nextTick()

    await contenedor.find('[data-test="resultado-adjuntar-facturas"] button').trigger('click')
    await contenedor.vm.$nextTick()

    expect(clienteApi.descargar).toHaveBeenCalledWith('/adjuntos/7/ver')
    const iframe = document.body.querySelector('iframe')
    expect(iframe?.getAttribute('src')).toBe('blob:mock-url')
    contenedor.unmount()
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
  })

  it('un fallo de red se muestra como error, sin lista de resultados', async () => {
    vi.mocked(clienteApi.subirArchivos).mockRejectedValue(new Error('fallo de red'))
    const contenedor = montar()
    await contenedor.vm.$nextTick()

    const zona = contenedor.find('[data-tour="adjuntar-facturas"] input[type="file"]')
    Object.defineProperty(zona.element, 'files', { value: [ficheroPdf('a.pdf')] })
    await zona.trigger('change')
    await contenedor.find('[data-tour="adjuntar-facturas"] form').trigger('submit')
    await contenedor.vm.$nextTick()

    expect(contenedor.text()).toContain('fallo de red')
    expect(contenedor.find('[data-test="resultado-adjuntar-facturas"]').exists()).toBe(false)
    contenedor.unmount()
  })
})
