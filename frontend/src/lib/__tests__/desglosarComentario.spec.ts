import { describe, expect, it } from 'vitest'
import { combinarEtiquetasConPrefijoVariable, desglosarComentario } from '../desglosarComentario'

describe('desglosarComentario', () => {
  it('descompone un comentario de agua con dos partidas', () => {
    const items = desglosarComentario(
      '1. A EDIFICIO EJEMPLO AGUA FRIA 29,26,AGUA CALIENTE 10,90',
      '-40.16',
    )

    expect(items).toEqual([
      { etiqueta: 'EDIFICIO EJEMPLO AGUA FRIA', importe: 29.26 },
      { etiqueta: 'AGUA CALIENTE', importe: 10.9 },
    ])
  })

  it('descompone un comentario de comunidad con cuatro partidas, quitando el sufijo de mes/año', () => {
    const items = desglosarComentario(
      '1. A EDIFICIO EJEMPLO CUOTA ORDINARIA SEP./2026 133,66,OBRAS ACCESIBILIDAD 27,58,G.19 23,46,G.19 8,24',
      '-192.94',
    )

    expect(items).toEqual([
      { etiqueta: 'EDIFICIO EJEMPLO CUOTA ORDINARIA', importe: 133.66 },
      { etiqueta: 'OBRAS ACCESIBILIDAD', importe: 27.58 },
      { etiqueta: 'G.19', importe: 23.46 },
      { etiqueta: 'G.19', importe: 8.24 },
    ])
  })

  it('reconoce el prefijo de numeración con código de propiedad ("J5 1. A ")', () => {
    const items = desglosarComentario(
      'J5 1. A EDIFICIO EJEMPLO AGUA CALIENTE 10,90,CALEFACCION 33,68',
      '-44.58',
    )

    expect(items).toEqual([
      { etiqueta: 'EDIFICIO EJEMPLO AGUA CALIENTE', importe: 10.9 },
      { etiqueta: 'CALEFACCION', importe: 33.68 },
    ])
  })

  it('un comentario de una sola partida, sin prefijo de numeración, también se reconoce', () => {
    const items = desglosarComentario(
      'G.19 EDIFICIO EJEMPLO INSTALACION BANDEJAS GARAJE 147,02',
      '-147.02',
    )

    expect(items).toEqual([
      { etiqueta: 'G.19 EDIFICIO EJEMPLO INSTALACION BANDEJAS GARAJE', importe: 147.02 },
    ])
  })

  it('reconoce el formato con el importe entre paréntesis tras los dos puntos', () => {
    const items = desglosarComentario(
      'Recibo Octubre-2026 / Bloque 1-P-2 1A: CUOTA ORDINARIA(100,37)',
      '-100.37',
    )

    expect(items).toEqual([{ etiqueta: 'CUOTA ORDINARIA', importe: 100.37 }])
  })

  it('el formato con paréntesis ignora ruido final tras el cierre del paréntesis', () => {
    const items = desglosarComentario(
      'Recibo Junio-2026 / Bloque 1-P-2 1A: CUOTA EXTRA(76,35)  Estado del contrato',
      '-76.35',
    )

    expect(items).toEqual([{ etiqueta: 'CUOTA EXTRA', importe: 76.35 }])
  })

  it('un comentario sin ese patrón (texto libre) no se desglosa', () => {
    expect(desglosarComentario('Bizum enviado a ANA EJEMPLO GARCIA', '-20.00')).toEqual([])
    expect(desglosarComentario('Recategorización interna', '-10.00')).toEqual([])
    expect(
      desglosarComentario(
        'CIUDAD EJEMPLO IBI URBANA 1er SEMESTRE 2026 CL CALLE EJEMPLO, 0001 BLQ.9',
        '-218.28',
      ),
    ).toEqual([])
  })

  it('sin comentario, no se desglosa', () => {
    expect(desglosarComentario(null, '-10.00')).toEqual([])
  })

  it('un mes trae el prefijo del edificio pegado a AGUA FRIA y el otro a AGUA CALIENTE: no deben quedar 4 partidas', () => {
    const items1 = desglosarComentario(
      '1. A EDIFICIO EJEMPLO AGUA FRIA 29,26,AGUA CALIENTE 10,90',
      '-40.16',
    )
    const items2 = desglosarComentario(
      '1. A EDIFICIO EJEMPLO AGUA CALIENTE 12,00,AGUA FRIA 31,00',
      '-43.00',
    )

    const totales = new Map<string, number>()
    for (const item of [...items1, ...items2]) {
      totales.set(item.etiqueta, (totales.get(item.etiqueta) ?? 0) + item.importe)
    }

    expect(combinarEtiquetasConPrefijoVariable(totales)).toEqual(
      new Map([
        ['AGUA FRIA', 29.26 + 31.0],
        ['AGUA CALIENTE', 10.9 + 12.0],
      ]),
    )
  })

  it('si la suma de las partidas no cuadra con el importe real, no se fía del parseo', () => {
    const items = desglosarComentario(
      '1. A EDIFICIO EJEMPLO AGUA FRIA 29,26,AGUA CALIENTE 10,90',
      '-99.99',
    )

    expect(items).toEqual([])
  })

  it('tampoco se fía del formato con paréntesis si la suma no cuadra', () => {
    const items = desglosarComentario(
      'Recibo Octubre-2026 / Bloque 1-P-2 1A: CUOTA ORDINARIA(100,37)',
      '-50.00',
    )

    expect(items).toEqual([])
  })
})
