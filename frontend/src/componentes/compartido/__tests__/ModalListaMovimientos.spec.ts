import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { Movimiento } from '@/api/tipos'
import { exportarTablaExcel } from '@/lib/exportarTabla'
import { formatearImporte } from '@/lib/formato'
import { useTiendaCategorias } from '@/stores/categorias'
import { useTiendaCuentas } from '@/stores/cuentas'
import { useTiendaMovimientos } from '@/stores/movimientos'
import GraficoCircularDistribucion from '../GraficoCircularDistribucion.vue'
import ModalListaMovimientos from '../ModalListaMovimientos.vue'

vi.mock('@/lib/dibujarGraficoCircular', () => ({
  dibujarGraficoCircular: vi
    .fn<(titulo: string, items: unknown[]) => Promise<Blob>>()
    .mockResolvedValue(new Blob(['x'])),
}))
vi.mock('@/lib/exportarTabla', () => ({
  exportarTablaExcel: vi.fn<(...args: unknown[]) => Promise<void>>(),
  exportarTablaPDF: vi.fn<(...args: unknown[]) => Promise<void>>(),
}))

const movimientos: Movimiento[] = [
  {
    id: 1,
    cuenta_id: 10,
    categoria_id: 100,
    subcategoria_id: 1000,
    fecha_valor: '2026-01-05',
    descripcion: 'Ba pago',
    comentario: null,
    importe: '-5.00',
    saldo: '95.00',
  },
  {
    id: 2,
    cuenta_id: 10,
    categoria_id: 100,
    subcategoria_id: null,
    fecha_valor: '2026-01-20',
    descripcion: 'Ab pago',
    comentario: null,
    importe: '-50.00',
    saldo: '45.00',
  },
  {
    id: 3,
    cuenta_id: 11,
    categoria_id: 100,
    subcategoria_id: 1000,
    fecha_valor: '2026-01-10',
    descripcion: 'Ca pago',
    comentario: null,
    importe: '-1.00',
    saldo: '44.00',
  },
]

function filasDeLaTabla(): string[][] {
  return Array.from(document.body.querySelectorAll('tbody tr')).map((fila) =>
    Array.from(fila.querySelectorAll('td')).map((c) => c.textContent?.trim() ?? ''),
  )
}

function montar(propsExtra: { movimientos?: Movimiento[]; cargando?: boolean } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const tiendaCuentas = useTiendaCuentas()
  tiendaCuentas.cuentas = [
    {
      id: 10,
      numero_cuenta: 'ES00 1111',
      alias: 'Nómina',
      entidad_bancaria: null,
      moneda: 'EUR',
      titular: null,
    },
    {
      id: 11,
      numero_cuenta: 'ES00 2222',
      alias: null,
      entidad_bancaria: null,
      moneda: 'EUR',
      titular: null,
    },
  ]
  const tiendaCategorias = useTiendaCategorias()
  tiendaCategorias.categorias = [
    {
      categoria: { id: 100, nombre: 'Ocio' },
      subcategorias: [{ id: 1000, nombre: 'Cine', categoria_id: 100 }],
    },
  ]

  return mount(ModalListaMovimientos, {
    attachTo: document.body,
    global: { plugins: [pinia] },
    props: { titulo: 'Total gastado', movimientos, ...propsExtra },
  })
}

describe('ModalListaMovimientos', () => {
  it('el enlace "Detalles" abre la modal con el título y el número de movimientos', async () => {
    const wrapper = montar()
    await wrapper.get('button').trigger('click')

    const modal = document.body.querySelector('[role="dialog"]')
    expect(modal?.textContent).toContain('Total gastado')
    expect(modal?.textContent).toContain('3 movimientos')
    wrapper.unmount()
  })

  it('con el slot "disparador", usa ese trigger en vez del enlace "Detalles" por defecto', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(ModalListaMovimientos, {
      attachTo: document.body,
      global: { plugins: [pinia] },
      props: { titulo: 'Total gastado', movimientos },
      slots: { disparador: '<button type="button">Ver detalle personalizado</button>' },
    })

    expect(wrapper.text()).not.toContain('Detalles')
    await wrapper.get('button').trigger('click')

    const modal = document.body.querySelector('[role="dialog"]')
    expect(modal?.textContent).toContain('Total gastado')
    wrapper.unmount()
  })

  it('sin ordenar, muestra los movimientos en el orden recibido, con cuenta/categoría/subcategoría resueltas', async () => {
    const wrapper = montar()
    await wrapper.get('button').trigger('click')

    const filas = filasDeLaTabla()
    expect(filas.map((fila) => fila[2])).toEqual(['Ba pago', 'Ab pago', 'Ca pago'])
    // Cuenta con alias muestra el alias; sin alias, el número de cuenta.
    expect(filas[0]).toEqual([
      'Nómina',
      '05/01/2026',
      'Ba pago',
      'Ocio',
      'Cine',
      formatearImporte('-5.00'),
      formatearImporte('95.00'),
      '',
    ])
    expect(filas[1]?.[0]).toBe('Nómina')
    expect(filas[1]?.[4]).toBe('') // sin subcategoría
    expect(filas[2]?.[0]).toBe('ES00 2222')
    wrapper.unmount()
  })

  it('al pulsar la cabecera Descripción, ordena alfabéticamente; al pulsar de nuevo, invierte', async () => {
    const wrapper = montar()
    await wrapper.get('button').trigger('click')

    const cabeceraDescripcion = document.body.querySelectorAll(
      'thead button',
    )[2] as HTMLButtonElement
    cabeceraDescripcion.click()
    await wrapper.vm.$nextTick()
    expect(filasDeLaTabla().map((fila) => fila[2])).toEqual(['Ab pago', 'Ba pago', 'Ca pago'])

    cabeceraDescripcion.click()
    await wrapper.vm.$nextTick()
    expect(filasDeLaTabla().map((fila) => fila[2])).toEqual(['Ca pago', 'Ba pago', 'Ab pago'])
    wrapper.unmount()
  })

  it('al pulsar la cabecera Importe, ordena numéricamente (no como texto)', async () => {
    const wrapper = montar()
    await wrapper.get('button').trigger('click')

    const cabeceraImporte = document.body.querySelectorAll('thead button')[5] as HTMLButtonElement
    cabeceraImporte.click()
    await wrapper.vm.$nextTick()

    expect(filasDeLaTabla().map((fila) => fila[5])).toEqual([
      formatearImporte('-50.00'),
      formatearImporte('-5.00'),
      formatearImporte('-1.00'),
    ])
    wrapper.unmount()
  })

  it('el botón Editar de una fila abre el panel de edición sobre la modal, sin cerrarla', async () => {
    const wrapper = montar()
    await wrapper.get('button').trigger('click')

    const tiendaMovimientos = useTiendaMovimientos()
    vi.spyOn(tiendaMovimientos, 'actualizar').mockResolvedValue({
      ...movimientos[0]!,
      descripcion: 'Ba pago editado',
    })

    const botonesEditar = document.body.querySelectorAll('tbody button[aria-label="Editar"]')
    ;(botonesEditar[0] as HTMLButtonElement).click()
    await nextTick()

    // Ambas capas (la modal de lista y el panel de edición) conviven en el DOM.
    const dialogos = document.body.querySelectorAll('[role="dialog"]')
    expect(dialogos.length).toBeGreaterThanOrEqual(2)
    expect(document.body.querySelector('[data-slot="sheet-title"]')?.textContent).toBe(
      'Editar movimiento',
    )
    expect((document.body.querySelector('#descripcion') as HTMLInputElement).value).toBe('Ba pago')

    const formulario = document.body.querySelector('form') as HTMLFormElement
    formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await nextTick()
    await nextTick()

    expect(tiendaMovimientos.actualizar).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ descripcion: 'Ba pago' }),
    )
    // Al cerrarse el panel de edición, la modal de lista sigue abierta.
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
    // El padre necesita saber que el movimiento cambió (p. ej. para refrescar
    // su propia lista, que es un snapshot y no se entera solo).
    expect(wrapper.emitted('movimiento-actualizado')).toEqual([
      [{ ...movimientos[0], descripcion: 'Ba pago editado' }],
    ])
    wrapper.unmount()
  })

  it('el botón "Agrupar por categoría" alterna entre la tabla plana y la agrupada', async () => {
    const wrapper = montar()
    await wrapper.get('button').trigger('click')

    expect(document.body.querySelector('table')).not.toBeNull()

    const botonAgrupar = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Agrupar por categoría'),
    ) as HTMLButtonElement
    botonAgrupar.click()
    await nextTick()

    expect(document.body.querySelector('table')).toBeNull() // sin nada expandido
    expect(document.body.textContent).toContain('Ocio')
    expect(document.body.textContent).toContain('3 mov.')

    const botonVerTodos = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Ver todos los movimientos'),
    ) as HTMLButtonElement
    botonVerTodos.click()
    await nextTick()

    expect(document.body.querySelector('table')).not.toBeNull()
    wrapper.unmount()
  })

  it('sin movimientos con desglose en el comentario, no aparece el botón de alternar', async () => {
    const wrapper = montar()
    await wrapper.get('button').trigger('click')

    const botonDistribucion = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="Ver distribución por categoría"]',
    )
    botonDistribucion?.click()
    await nextTick()

    expect(document.body.textContent).toContain('Distribución por categoría')
    expect(
      Array.from(document.body.querySelectorAll('button')).some((b) =>
        b.textContent?.includes('Ver desglose del comentario'),
      ),
    ).toBe(false)
    wrapper.unmount()
  })

  it('con un movimiento con desglose en el comentario, alternar muestra las partidas en vez de la categoría', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const tiendaCuentas = useTiendaCuentas()
    tiendaCuentas.cuentas = [
      {
        id: 10,
        numero_cuenta: 'ES00 1111',
        alias: 'Nómina',
        entidad_bancaria: null,
        moneda: 'EUR',
        titular: null,
      },
    ]
    const tiendaCategorias = useTiendaCategorias()
    tiendaCategorias.categorias = [
      { categoria: { id: 100, nombre: 'Gastos mantenimiento pisos' }, subcategorias: [] },
    ]

    const movimientoConDesglose: Movimiento = {
      id: 10,
      cuenta_id: 10,
      categoria_id: 100,
      subcategoria_id: null,
      fecha_valor: '2026-09-02',
      descripcion: 'Recibo C.P. ADMINISTRADOR EJEMPLO',
      comentario: '1. A EDIFICIO EJEMPLO AGUA FRIA 29,26,AGUA CALIENTE 10,90',
      importe: '-40.16',
      saldo: '100.00',
    }

    const wrapper = mount(ModalListaMovimientos, {
      attachTo: document.body,
      global: { plugins: [pinia] },
      props: {
        titulo: 'Agua Fria y agua caliente — Sep 2026',
        movimientos: [movimientoConDesglose],
      },
    })
    await wrapper.get('button').trigger('click')

    const botonDistribucion = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="Ver distribución por categoría"]',
    )
    botonDistribucion?.click()
    await nextTick()

    const botonAlternar = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Ver desglose del comentario'),
    ) as HTMLButtonElement
    expect(botonAlternar).toBeTruthy()

    let grafico = wrapper.findComponent(GraficoCircularDistribucion)
    expect(grafico.props('items')).toEqual([{ nombre: 'Gastos mantenimiento pisos', total: 40.16 }])

    botonAlternar.click()
    await nextTick()

    expect(document.body.textContent).toContain('Desglose por concepto')
    grafico = wrapper.findComponent(GraficoCircularDistribucion)
    // combinarEtiquetasConPrefijoVariable procesa las etiquetas de más corta a
    // más larga, así que el orden ya no es el de inserción original.
    expect(grafico.props('items')).toEqual([
      { nombre: 'AGUA CALIENTE', total: 10.9 },
      { nombre: 'EDIFICIO EJEMPLO AGUA FRIA', total: 29.26 },
    ])
    wrapper.unmount()
  })

  it('cuando el prefijo del edificio va pegado a una partida distinta cada mes, el desglose las fusiona en vez de duplicarlas', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const tiendaCuentas = useTiendaCuentas()
    tiendaCuentas.cuentas = [
      {
        id: 10,
        numero_cuenta: 'ES00 1111',
        alias: 'Nómina',
        entidad_bancaria: null,
        moneda: 'EUR',
        titular: null,
      },
    ]
    const tiendaCategorias = useTiendaCategorias()
    tiendaCategorias.categorias = [
      { categoria: { id: 100, nombre: 'Gastos mantenimiento pisos' }, subcategorias: [] },
    ]

    const movimientosDosMeses: Movimiento[] = [
      {
        id: 10,
        cuenta_id: 10,
        categoria_id: 100,
        subcategoria_id: null,
        fecha_valor: '2026-09-02',
        descripcion: 'Recibo C.P. ADMINISTRADOR EJEMPLO',
        comentario: '1. A EDIFICIO EJEMPLO AGUA FRIA 29,26,AGUA CALIENTE 10,90',
        importe: '-40.16',
        saldo: '100.00',
      },
      {
        id: 11,
        cuenta_id: 10,
        categoria_id: 100,
        subcategoria_id: null,
        fecha_valor: '2026-10-02',
        descripcion: 'Recibo C.P. ADMINISTRADOR EJEMPLO',
        comentario: '1. A EDIFICIO EJEMPLO AGUA CALIENTE 12,00,AGUA FRIA 31,00',
        importe: '-43.00',
        saldo: '57.00',
      },
    ]

    const wrapper = mount(ModalListaMovimientos, {
      attachTo: document.body,
      global: { plugins: [pinia] },
      props: {
        titulo: 'Agua Fria y agua caliente — 2026',
        movimientos: movimientosDosMeses,
      },
    })
    await wrapper.get('button').trigger('click')

    const botonDistribucion = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="Ver distribución por categoría"]',
    )
    botonDistribucion?.click()
    await nextTick()

    const botonAlternar = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Ver desglose del comentario'),
    ) as HTMLButtonElement
    botonAlternar.click()
    await nextTick()

    const grafico = wrapper.findComponent(GraficoCircularDistribucion)
    expect(grafico.props('items')).toEqual([
      { nombre: 'AGUA FRIA', total: 29.26 + 31.0 },
      { nombre: 'AGUA CALIENTE', total: 10.9 + 12.0 },
    ])
    wrapper.unmount()
  })

  describe('exportar a Excel con la imagen del desglose', () => {
    it('sin ningún movimiento con desglose, exporta sin capturar nada', async () => {
      const wrapper = montar() // los 3 movimientos base no tienen comentario
      await wrapper.get('button').trigger('click')

      const botonExcel = document.body.querySelector<HTMLButtonElement>(
        '[aria-label="Exportar a Excel"]',
      )!
      botonExcel.click()
      await nextTick()
      await nextTick()

      expect(exportarTablaExcel).toHaveBeenCalledOnce()
      expect(vi.mocked(exportarTablaExcel).mock.calls[0]?.[3]).toBeNull()
      wrapper.unmount()
    })

    it('con un movimiento con desglose, captura esa vista y la pasa a exportarTablaExcel', async () => {
      const pinia = createPinia()
      setActivePinia(pinia)
      const tiendaCuentas = useTiendaCuentas()
      tiendaCuentas.cuentas = [
        {
          id: 10,
          numero_cuenta: 'ES00 1111',
          alias: 'Nómina',
          entidad_bancaria: null,
          moneda: 'EUR',
          titular: null,
        },
      ]
      const tiendaCategorias = useTiendaCategorias()
      tiendaCategorias.categorias = [
        { categoria: { id: 100, nombre: 'Gastos mantenimiento pisos' }, subcategorias: [] },
      ]
      const movimientoConDesglose: Movimiento = {
        id: 10,
        cuenta_id: 10,
        categoria_id: 100,
        subcategoria_id: null,
        fecha_valor: '2026-09-02',
        descripcion: 'Recibo C.P. ADMINISTRADOR EJEMPLO',
        comentario: '1. A EDIFICIO EJEMPLO AGUA FRIA 29,26,AGUA CALIENTE 10,90',
        importe: '-40.16',
        saldo: '100.00',
      }

      const wrapper = mount(ModalListaMovimientos, {
        attachTo: document.body,
        global: { plugins: [pinia] },
        props: {
          titulo: 'Agua Fria y agua caliente — Sep 2026',
          movimientos: [movimientoConDesglose],
        },
      })
      await wrapper.get('button').trigger('click')

      const botonExcel = document.body.querySelector<HTMLButtonElement>(
        '[aria-label="Exportar a Excel"]',
      )!
      botonExcel.click()
      await new Promise((resolver) => setTimeout(resolver, 0))

      const { dibujarGraficoCircular } = await import('@/lib/dibujarGraficoCircular')
      expect(dibujarGraficoCircular).toHaveBeenCalledWith(
        'Desglose por concepto — Agua Fria y agua caliente — Sep 2026',
        [
          { nombre: 'AGUA CALIENTE', total: 10.9 },
          { nombre: 'EDIFICIO EJEMPLO AGUA FRIA', total: 29.26 },
        ],
      )
      expect(exportarTablaExcel).toHaveBeenCalledOnce()
      expect(vi.mocked(exportarTablaExcel).mock.calls[0]?.[3]).toBeInstanceOf(Blob)
      wrapper.unmount()
    })

    it('mientras "cargando" es true, los botones de exportar y de distribución están deshabilitados', async () => {
      // Reproduce el hueco real: el padre (p. ej. el resumen anual) ya ha
      // abierto la modal pero los movimientos del año todavía se están
      // pidiendo (12 peticiones en paralelo), así que `movimientos` sigue
      // siendo `[]` un instante. Sin "cargando", eso generaría un Excel sin
      // filas y sin el desglose aunque los datos lleguen un momento después.
      const wrapper = montar({ movimientos: [], cargando: true })
      await wrapper.get('button').trigger('click')

      expect(document.body.textContent).toContain('Cargando movimientos')
      const botonExcel = document.body.querySelector<HTMLButtonElement>(
        '[aria-label="Exportar a Excel"]',
      )!
      const botonDistribucion = document.body.querySelector<HTMLButtonElement>(
        '[aria-label="Ver distribución por categoría"]',
      )!
      expect(botonExcel.disabled).toBe(true)
      expect(botonDistribucion.disabled).toBe(true)

      botonExcel.click()
      await new Promise((resolver) => setTimeout(resolver, 0))
      expect(exportarTablaExcel).not.toHaveBeenCalled()
      wrapper.unmount()
    })
  })
})
