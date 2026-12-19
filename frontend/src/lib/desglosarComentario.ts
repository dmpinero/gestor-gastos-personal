export interface ItemDesglose {
  etiqueta: string
  importe: number
}

// Prefijo de numeración del comentario, con variantes vistas realmente:
// "1. A ", "J5 1. A ", "5 1. A ".
const PATRON_PREFIJO_NUMERACION = /^(?:[A-Z0-9]{1,4}\s+)?\d+\.\s*A\s+/i
// Sufijo de mes/año pegado a una partida (p. ej. "CUOTA ORDINARIA SEP./2026"):
// se quita para que la misma partida agregue igual en todos los meses.
const PATRON_SUFIJO_MES_ANIO = /\s+(?:ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)\.?\/\d{4}/gi
// Una partida es "etiqueta" + importe con coma decimal, seguido de coma
// (más partidas) o fin de cadena.
const PATRON_PARTIDA = /([^,]+?)\s*(-?\d+,\d{2})(?:,|$)/g

function aNumero(texto: string): number {
  return Number(texto.replace(',', '.'))
}

/**
 * Descompone un comentario con desglose embebido (p. ej. "1. A EDIFICIO
 * EJEMPLO AGUA FRIA 30,30,AGUA CALIENTE 10,90") en sus partidas. Devuelve `[]` si el
 * comentario no sigue ese patrón (texto libre normal) o si la suma de las
 * partidas no coincide con el importe real del movimiento: mejor no
 * desglosar que desglosar mal un importe de dinero real.
 */
export function desglosarComentario(
  comentario: string | null,
  importeMovimiento: string,
): ItemDesglose[] {
  if (!comentario) return []

  const texto = comentario
    .trim()
    .replace(PATRON_PREFIJO_NUMERACION, '')
    .replace(PATRON_SUFIJO_MES_ANIO, '')

  const items: ItemDesglose[] = []
  for (const coincidencia of texto.matchAll(PATRON_PARTIDA)) {
    const etiqueta = coincidencia[1]!.trim()
    const importe = aNumero(coincidencia[2]!)
    if (etiqueta === '' || Number.isNaN(importe)) continue
    items.push({ etiqueta, importe })
  }
  if (items.length === 0) return []

  const suma = items.reduce((total, item) => total + item.importe, 0)
  if (Math.abs(suma - Math.abs(Number(importeMovimiento))) > 0.01) return []

  return items
}
