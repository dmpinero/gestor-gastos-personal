import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clienteApi } from '@/api/cliente'
import ModalVisorPdf from '../ModalVisorPdf.vue'

vi.mock('@/api/cliente', () => ({
  clienteApi: { descargar: vi.fn<(ruta: string) => Promise<Blob>>() },
}))

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function montar() {
  return mount(ModalVisorPdf, { attachTo: document.body })
}

function botonCerrar(): HTMLButtonElement | undefined {
  return Array.from(
    document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
  ).find((boton) => boton.textContent?.trim() === 'Cerrar')
}

describe('ModalVisorPdf', () => {
  it('descarga el fichero y lo muestra en un iframe apuntando a una URL de objeto', async () => {
    const blob = new Blob(['contenido'], { type: 'application/pdf' })
    vi.mocked(clienteApi.descargar).mockResolvedValue(blob)
    const createObjectURL = vi.fn<(blob: Blob) => string>().mockReturnValue('blob:mock-url')
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL,
      revokeObjectURL: vi.fn<(url: string) => void>(),
    })

    const wrapper = montar()
    await wrapper.vm.abrir('/adjuntos/1/ver', 'Ticket Mercadona.pdf')
    await wrapper.vm.$nextTick()

    expect(clienteApi.descargar).toHaveBeenCalledWith('/adjuntos/1/ver')
    expect(createObjectURL).toHaveBeenCalledWith(blob)
    const iframe = document.body.querySelector('iframe')
    expect(iframe?.getAttribute('src')).toBe('blob:mock-url')
    expect(iframe?.getAttribute('title')).toBe('Ticket Mercadona.pdf')
    wrapper.unmount()
  })

  it('libera la URL de objeto anterior al cerrar el modal', async () => {
    const blob = new Blob(['contenido'])
    vi.mocked(clienteApi.descargar).mockResolvedValue(blob)
    const revokeObjectURL = vi.fn<(url: string) => void>()
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn<(blob: Blob) => string>().mockReturnValue('blob:mock-url'),
      revokeObjectURL,
    })

    const wrapper = montar()
    await wrapper.vm.abrir('/adjuntos/1/ver', 'Ticket.pdf')
    botonCerrar()?.click()
    await wrapper.vm.$nextTick()

    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
    wrapper.unmount()
  })

  it('si falla la descarga muestra un mensaje de error y no un iframe', async () => {
    vi.mocked(clienteApi.descargar).mockRejectedValue(new Error('fallo de red'))

    const wrapper = montar()
    await wrapper.vm.abrir('/adjuntos/1/ver', 'Ticket.pdf')
    await wrapper.vm.$nextTick()

    expect(document.body.querySelector('iframe')).toBeNull()
    expect(document.body.textContent).toContain('No se ha podido cargar el fichero.')
    wrapper.unmount()
  })
})
