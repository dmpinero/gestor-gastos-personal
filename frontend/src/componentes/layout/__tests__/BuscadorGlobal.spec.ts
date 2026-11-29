import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clienteApi } from '@/api/cliente'
import type { Movimiento } from '@/api/tipos'
import { useTiendaCategorias } from '@/stores/categorias'
import { useTiendaCuentas } from '@/stores/cuentas'
import BuscadorGlobal from '../BuscadorGlobal.vue'

vi.mock('@/api/cliente', () => ({
  clienteApi: {
    obtener: vi.fn<(...args: unknown[]) => unknown>(),
    crear: vi.fn<(...args: unknown[]) => unknown>(),
    actualizar: vi.fn<(...args: unknown[]) => unknown>(),
    eliminar: vi.fn<(...args: unknown[]) => unknown>(),
  },
}))

function crearMovimiento(datos: Partial<Movimiento> = {}): Movimiento {
  return {
    id: 1,
    cuenta_id: 1,
    categoria_id: 100,
    subcategoria_id: null,
    fecha_valor: '2026-01-15',
    descripcion: 'Pago en PAYPAL',
    comentario: null,
    importe: '-10.00',
    saldo: '100.00',
    origen: null,
    ...datos,
  }
}

const CUENTAS_FIJAS = [
  {
    id: 1,
    numero_cuenta: 'ES00 1234',
    alias: 'Cuenta nómina',
    entidad_bancaria: null,
    moneda: null,
    titular: null,
  },
]
const CATEGORIAS_FIJAS = [{ categoria: { id: 100, nombre: 'Compras' }, subcategorias: [] }]

// PanelEdicionMovimiento (que BuscadorGlobal siempre renderiza) recarga
// cuentas y categorías en su propio onMounted: el mock de clienteApi.obtener
// debe distinguir la ruta pedida, o esas peticiones sobrescribirían las
// tiendas con la lista de movimientos del test.
function mockearClienteApi(movimientos: Movimiento[]): void {
  vi.mocked(clienteApi.obtener).mockImplementation((ruta: string) => {
    if (ruta === '/cuentas') return Promise.resolve(CUENTAS_FIJAS)
    if (ruta === '/categorias') return Promise.resolve(CATEGORIAS_FIJAS)
    return Promise.resolve(movimientos)
  })
}

function montar() {
  const pinia = createPinia()
  setActivePinia(pinia)

  const tiendaCuentas = useTiendaCuentas()
  tiendaCuentas.cuentas = CUENTAS_FIJAS
  const tiendaCategorias = useTiendaCategorias()
  tiendaCategorias.categorias = CATEGORIAS_FIJAS

  return mount(BuscadorGlobal, { global: { plugins: [pinia] }, attachTo: document.body })
}

describe('BuscadorGlobal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  it('al abrir, carga los movimientos de todas las cuentas', async () => {
    mockearClienteApi([crearMovimiento()])
    const wrapper = montar()

    await wrapper.get('button[aria-label="Buscar en toda la aplicación"]').trigger('click')
    await wrapper.vm.$nextTick()
    await Promise.resolve()

    expect(clienteApi.obtener).toHaveBeenCalledWith('/movimientos?cuenta_id=1')
    expect(document.body.textContent).toContain('Escribe algo para buscar entre 1 movimientos')
  })

  it('encuentra un movimiento por el texto de su comentario, no solo por su descripción', async () => {
    mockearClienteApi([
      crearMovimiento({ id: 1, descripcion: 'Recibo luz', comentario: null }),
      crearMovimiento({
        id: 2,
        descripcion: 'Recibo agua',
        comentario: 'Gasto comunidad propietarios',
      }),
    ])
    const wrapper = montar()
    await wrapper.get('button[aria-label="Buscar en toda la aplicación"]').trigger('click')
    await Promise.resolve()
    await nextTick()

    const campoBusqueda = document.body.querySelector(
      'input[placeholder="Escribe para buscar…"]',
    ) as HTMLInputElement
    campoBusqueda.value = 'comunidad propietarios'
    campoBusqueda.dispatchEvent(new Event('input'))
    await nextTick()

    const filas = document.body.querySelectorAll('tbody tr')
    expect(filas).toHaveLength(1)
    expect(filas[0]?.textContent).toContain('Recibo agua')
  })

  it('sin coincidencias, muestra "Sin resultados."', async () => {
    mockearClienteApi([crearMovimiento({ descripcion: 'Recibo luz' })])
    const wrapper = montar()
    await wrapper.get('button[aria-label="Buscar en toda la aplicación"]').trigger('click')
    await Promise.resolve()
    await nextTick()

    const campoBusqueda = document.body.querySelector(
      'input[placeholder="Escribe para buscar…"]',
    ) as HTMLInputElement
    campoBusqueda.value = 'texto que no existe en ningún movimiento'
    campoBusqueda.dispatchEvent(new Event('input'))
    await nextTick()

    expect(document.body.textContent).toContain('Sin resultados.')
  })
})
