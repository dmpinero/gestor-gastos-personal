import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import type { AnalisisImportacionExcel, FilaPropuesta } from '@/api/tipos'
import ModalRevisionImportacionExcel from '../ModalRevisionImportacionExcel.vue'

afterEach(() => {
  document.body.innerHTML = ''
})

function _fila(datos: Partial<FilaPropuesta> = {}): FilaPropuesta {
  return {
    fecha_valor: '2026-01-15',
    descripcion: 'Pago en comercio',
    comentario: null,
    importe: '-10.00',
    saldo: '100.00',
    categoria: 'Varios',
    subcategoria: null,
    categoria_original_excel: 'Varios',
    subcategoria_original_excel: null,
    propuesta_automatica: false,
    asociar_ticket_mercadona: false,
    ...datos,
  }
}

function montar() {
  return mount(ModalRevisionImportacionExcel, { attachTo: document.body })
}

function botonPorTexto(texto: string): HTMLButtonElement | undefined {
  return Array.from(
    document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
  ).find((boton) => boton.textContent?.trim() === texto)
}

describe('ModalRevisionImportacionExcel', () => {
  it('una fila de Mercadona muestra el checkbox de ticket, premarcado según la propuesta', async () => {
    const wrapper = montar()
    const analisis: AnalisisImportacionExcel = {
      cabecera: { numero_cuenta: 'ES00 1234', titular: null },
      filas: [
        _fila({
          descripcion: 'Pago en MERCADONA BURGOCENTRO',
          asociar_ticket_mercadona: true,
        }),
      ],
    }
    wrapper.vm.abrir(analisis, 'movimientos.xlsx')
    await nextTick()

    const casillas = document.body.querySelectorAll('[role="checkbox"]')
    expect(casillas).toHaveLength(1)
    expect(casillas[0]?.getAttribute('aria-checked')).toBe('true')
    wrapper.unmount()
  })

  it('una fila sin "MERCADONA" en la descripción no muestra el checkbox', async () => {
    const wrapper = montar()
    const analisis: AnalisisImportacionExcel = {
      cabecera: { numero_cuenta: 'ES00 1234', titular: null },
      filas: [_fila({ descripcion: 'Pago en otro comercio' })],
    }
    wrapper.vm.abrir(analisis, 'movimientos.xlsx')
    await nextTick()

    expect(document.body.querySelectorAll('[role="checkbox"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it('desmarcar el checkbox antes de confirmar viaja como false en el resultado', async () => {
    const wrapper = montar()
    const analisis: AnalisisImportacionExcel = {
      cabecera: { numero_cuenta: 'ES00 1234', titular: null },
      filas: [_fila({ descripcion: 'Pago en MERCADONA', asociar_ticket_mercadona: true })],
    }
    const resultado = wrapper.vm.abrir(analisis, 'movimientos.xlsx')
    await nextTick()

    const casilla = document.body.querySelector('[role="checkbox"]') as HTMLElement
    casilla.click()
    await nextTick()
    botonPorTexto('Confirmar importación')?.click()

    const analisisConfirmado = await resultado
    expect(analisisConfirmado?.filas[0]?.asociar_ticket_mercadona).toBe(false)
    wrapper.unmount()
  })

  it('cancelar resuelve con null sin enviar cambios', async () => {
    const wrapper = montar()
    const analisis: AnalisisImportacionExcel = {
      cabecera: { numero_cuenta: 'ES00 1234', titular: null },
      filas: [_fila()],
    }
    const resultado = wrapper.vm.abrir(analisis, 'movimientos.xlsx')
    await nextTick()

    botonPorTexto('Cancelar')?.click()

    expect(await resultado).toBeNull()
    wrapper.unmount()
  })
})
