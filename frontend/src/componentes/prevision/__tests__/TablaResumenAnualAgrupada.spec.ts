import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FilaResumenAnual } from '@/api/tipos'
import { formatearImporte } from '@/lib/formato'
import { useTiendaCategorias } from '@/stores/categorias'
import TablaResumenAnualAgrupada from '../TablaResumenAnualAgrupada.vue'

function crearFila(datos: Partial<FilaResumenAnual> = {}): FilaResumenAnual {
  return {
    concepto_id: 1,
    categoria_id: 100,
    subcategoria_id: null,
    nombre: 'Amazon Prime',
    periodicidad: 'mensual',
    valores: Array.from({ length: 12 }, (_, indice) => ({
      mes: indice + 1,
      importe: '-9.99',
      origen: 'real' as const,
    })),
    cancelado: false,
    ...datos,
  }
}

function montar(props: {
  titulo: string
  filas: FilaResumenAnual[]
  mensajeVacio: string
  anio?: number
}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const tiendaCategorias = useTiendaCategorias()
  tiendaCategorias.categorias = [
    { categoria: { id: 100, nombre: 'Suscripciones' }, subcategorias: [] },
    { categoria: { id: 200, nombre: 'Alimentación' }, subcategorias: [] },
  ]

  return mount(TablaResumenAnualAgrupada, {
    global: { plugins: [pinia] },
    props: { anio: 2026, ...props },
    attachTo: document.body,
  })
}

describe('TablaResumenAnualAgrupada', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  afterEach(() => {
    vi.useRealTimers()
  })
  it('sin filas, muestra el mensaje vacío', () => {
    const wrapper = montar({ titulo: 'Gastos', filas: [], mensajeVacio: 'Nada que mostrar' })
    expect(wrapper.text()).toContain('Nada que mostrar')
  })

  it('muestra una fila por categoría, colapsada por defecto, con su total anual y número de conceptos', () => {
    const wrapper = montar({
      titulo: 'Gastos',
      filas: [
        crearFila({ concepto_id: 1, categoria_id: 100 }),
        crearFila({ concepto_id: 2, categoria_id: 200, nombre: 'Supermercado' }),
      ],
      mensajeVacio: 'Vacío',
    })

    const filasCategoria = wrapper.findAll('button[aria-expanded]')
    expect(filasCategoria).toHaveLength(2)
    expect(filasCategoria[0]?.attributes('aria-expanded')).toBe('false')
    expect(wrapper.text()).toContain('Suscripciones')
    expect(wrapper.text()).toContain('Alimentación')
    expect(wrapper.text()).toContain(formatearImporte(-9.99 * 12))
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('al expandir una categoría, muestra la tabla de conceptos de esa categoría', async () => {
    const wrapper = montar({
      titulo: 'Gastos',
      filas: [
        crearFila({ concepto_id: 1, categoria_id: 100, nombre: 'Amazon Prime' }),
        crearFila({ concepto_id: 2, categoria_id: 200, nombre: 'Supermercado' }),
      ],
      mensajeVacio: 'Vacío',
    })

    const boton = wrapper
      .findAll('button[aria-expanded]')
      .find((b) => b.text().includes('Suscripciones'))!
    await boton.trigger('click')

    const tabla = wrapper.find('table')
    expect(tabla.exists()).toBe(true)
    expect(tabla.text()).toContain('Amazon Prime')
    expect(tabla.text()).not.toContain('Supermercado')
  })

  it('muestra la media mensual anual de la categoría junto al total', () => {
    // Año 2026 ya cerrado (estamos en 2027): se reparte entre los 12 meses.
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-15'))
    const wrapper = montar({
      titulo: 'Gastos',
      filas: [crearFila({ concepto_id: 1, categoria_id: 100 })],
      mensajeVacio: 'Vacío',
    })

    // Un único concepto de -9,99 €/mes durante los 12 meses: la media
    // mensual anual de la categoría coincide con el propio importe mensual.
    expect(wrapper.text()).toContain(`${formatearImporte(-9.99)}/mes`)
    vi.useRealTimers()
  })

  it('en un año anterior al actual, la media siempre se reparte entre los 12 meses', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-15'))
    const wrapper = montar({
      titulo: 'Gastos',
      filas: [crearFila({ concepto_id: 1, categoria_id: 100 })],
      mensajeVacio: 'Vacío',
      anio: 2025,
    })

    expect(wrapper.text()).toContain(`${formatearImporte(-9.99)}/mes`)
    vi.useRealTimers()
  })

  it('en el año en curso, la media se reparte solo entre los meses ya transcurridos', () => {
    // 29 de noviembre: noviembre cuenta, diciembre todavía no ha llegado.
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-29'))
    const wrapper = montar({
      titulo: 'Gastos',
      filas: [crearFila({ concepto_id: 1, categoria_id: 100 })],
      mensajeVacio: 'Vacío',
      anio: 2026,
    })

    // -9,99 €/mes durante 12 meses = -119,88 € de total confirmado,
    // repartido entre 11 meses transcurridos: -10,90 €/mes.
    expect(wrapper.text()).toContain(`${formatearImporte(-10.9)}/mes`)
    vi.useRealTimers()
  })

  it('el 1 de diciembre, diciembre ya cuenta en el reparto de la media', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01'))
    const wrapper = montar({
      titulo: 'Gastos',
      filas: [crearFila({ concepto_id: 1, categoria_id: 100 })],
      mensajeVacio: 'Vacío',
      anio: 2026,
    })

    expect(wrapper.text()).toContain(`${formatearImporte(-9.99)}/mes`)
    vi.useRealTimers()
  })

  it('el total, la media y la distribución ignoran los meses "previsto" (en gris), solo cuentan real/ajustado', async () => {
    // Año 2026 ya cerrado (estamos en 2027): la media se reparte entre los
    // 12 meses, no según el mes en curso.
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-15'))
    const soloPrevisto = crearFila({
      concepto_id: 1,
      categoria_id: 100,
      nombre: 'Seguro anual',
      valores: Array.from({ length: 12 }, (_, indice) => ({
        mes: indice + 1,
        importe: '-120.00',
        origen: 'previsto' as const,
      })),
    })
    const conUnMesReal = crearFila({
      concepto_id: 2,
      categoria_id: 100,
      nombre: 'Netflix',
      valores: Array.from({ length: 12 }, (_, indice) => ({
        mes: indice + 1,
        importe: '-12.00',
        origen: indice === 0 ? ('real' as const) : ('previsto' as const),
      })),
    })
    const wrapper = montar({
      titulo: 'Gastos',
      filas: [soloPrevisto, conUnMesReal],
      mensajeVacio: 'Vacío',
    })

    // Total: solo el único mes real de Netflix (-12,00 €) cuenta; los 11
    // previstos de Netflix y los 12 de Seguro anual quedan fuera.
    expect(wrapper.text()).toContain(formatearImporte(-12))
    // Media: ese mismo total repartido entre los 12 meses del año: -1,00 €/mes.
    expect(wrapper.text()).toContain(`${formatearImporte(-1)}/mes`)

    await wrapper.get('button[aria-label="Ver distribución de conceptos"]').trigger('click')
    const dialogo = document.body.querySelector('[role="dialog"]')
    expect(dialogo?.textContent).toContain('Netflix')
    // "Seguro anual" no tiene ningún mes real/ajustado: queda fuera del
    // gráfico de distribución por completo.
    expect(dialogo?.textContent).not.toContain('Seguro anual')
  })

  it('el icono de distribución abre un diálogo con los conceptos de esa categoría', async () => {
    const wrapper = montar({
      titulo: 'Gastos',
      filas: [
        crearFila({ concepto_id: 1, categoria_id: 100, nombre: 'Amazon Prime' }),
        crearFila({ concepto_id: 2, categoria_id: 200, nombre: 'Supermercado' }),
      ],
      mensajeVacio: 'Vacío',
    })

    expect(document.body.querySelector('[role="dialog"]')).toBeNull()

    const botonesDistribucion = wrapper.findAll(
      'button[aria-label="Ver distribución de conceptos"]',
    )
    expect(botonesDistribucion).toHaveLength(2)
    const filaSuscripciones = wrapper
      .findAll('.overflow-hidden.rounded-lg.border')
      .find((f) => f.text().includes('Suscripciones'))!
    await filaSuscripciones
      .get('button[aria-label="Ver distribución de conceptos"]')
      .trigger('click')

    const dialogo = document.body.querySelector('[role="dialog"]')
    expect(dialogo).not.toBeNull()
    expect(dialogo?.textContent).toContain('Suscripciones')
    expect(dialogo?.textContent).toContain('Amazon Prime')
    expect(dialogo?.textContent).not.toContain('Supermercado')
  })

  it('editar-celda dentro de una categoría expandida se reenvía tal cual', async () => {
    const wrapper = montar({
      titulo: 'Gastos',
      filas: [crearFila({ concepto_id: 1, categoria_id: 100 })],
      mensajeVacio: 'Vacío',
    })

    await wrapper.get('button[aria-expanded]').trigger('click')
    await wrapper.get('tbody td:nth-of-type(2) button').trigger('click')
    const input = wrapper.get('td input')
    await input.setValue('-60.00')
    await input.trigger('keydown.enter')

    expect(wrapper.emitted('editar-celda')).toEqual([[1, 1, '-60.00']])
  })
})
