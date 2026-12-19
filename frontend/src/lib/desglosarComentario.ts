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

// Formato 1: partidas separadas por comas, cada una "etiqueta" + importe con
// coma decimal, seguido de coma (más partidas) o fin de cadena. Ej.:
// "1. A EDIFICIO EJEMPLO AGUA FRIA 30,30,AGUA CALIENTE 10,90".
const PATRON_PARTIDAS_SEPARADAS_POR_COMA = /([^,]+?)\s*(-?\d+,\d{2})(?:,|$)/g
// Formato 2: una única partida tras los dos puntos, con el importe entre
// paréntesis. Ej.: "Recibo Octubre-2026 / Bloque 1-P-2 1A:
// CUOTA ORDINARIA(100,37)".
const PATRON_PARTIDA_ENTRE_PARENTESIS = /:\s*([^():]+?)\((-?\d+,\d{2})\)/g

const PATRONES_DE_PARTIDAS = [PATRON_PARTIDAS_SEPARADAS_POR_COMA, PATRON_PARTIDA_ENTRE_PARENTESIS]

function aNumero(texto: string): number {
  return Number(texto.replace(',', '.'))
}

function extraerConPatron(texto: string, patron: RegExp): ItemDesglose[] {
  const items: ItemDesglose[] = []
  for (const coincidencia of texto.matchAll(patron)) {
    const etiqueta = coincidencia[1]!.trim()
    const importe = aNumero(coincidencia[2]!)
    if (etiqueta === '' || Number.isNaN(importe)) continue
    items.push({ etiqueta, importe })
  }
  return items
}

/**
 * Descompone un comentario con desglose embebido (p. ej. "1. A EDIFICIO
 * EJEMPLO AGUA FRIA 30,30,AGUA CALIENTE 10,90", o "Recibo Octubre-2026 /
 * Bloque 1-P-2 1A: CUOTA ORDINARIA(100,37)") en sus partidas. Devuelve `[]`
 * si el comentario no sigue ninguno de los formatos reconocidos (texto
 * libre normal) o si la suma de las partidas no coincide con el importe
 * real del movimiento: mejor no desglosar que desglosar mal un importe de
 * dinero real.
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

  for (const patron of PATRONES_DE_PARTIDAS) {
    const items = extraerConPatron(texto, patron)
    if (items.length === 0) continue

    const suma = items.reduce((total, item) => total + item.importe, 0)
    if (Math.abs(suma - Math.abs(Number(importeMovimiento))) <= 0.01) return items
  }

  return []
}

/**
 * Una misma partida puede aparecer con un prefijo pegado (p. ej. el nombre
 * del edificio) en unos meses y sin él en otros: el prefijo sólo queda
 * pegado a la partida que va primera en el comentario, y el orden de las
 * partidas puede cambiar de un mes a otro ("EDIFICIO EJEMPLO AGUA CALIENTE"
 * un mes, "AGUA CALIENTE" otro). Devuelve, para cada etiqueta recibida, la
 * etiqueta "canónica" con la que agregarla: la más corta de la que es
 * sufijo por palabras completas (o ella misma si no lo es de ninguna).
 */
function etiquetasCanonicas(etiquetas: string[]): Map<string, string> {
  const claves = [...new Set(etiquetas)].sort((a, b) => a.length - b.length)
  const fusionadas = new Set<string>()
  const canonica = new Map<string, string>()

  for (const clave of claves) {
    if (fusionadas.has(clave)) continue
    canonica.set(clave, clave)
    for (const otra of claves) {
      if (otra === clave || fusionadas.has(otra)) continue
      if (otra.toUpperCase().endsWith(` ${clave.toUpperCase()}`)) {
        canonica.set(otra, clave)
        fusionadas.add(otra)
      }
    }
  }
  return canonica
}

/**
 * Al agregar partidas de varios meses, fusiona las que son la misma partida
 * con el prefijo del edificio pegado de forma variable (ver
 * `etiquetasCanonicas`), para que no queden contadas como partidas
 * distintas.
 */
export function combinarEtiquetasConPrefijoVariable(
  totales: Map<string, number>,
): Map<string, number> {
  const claves = [...totales.keys()].sort((a, b) => a.length - b.length)
  const canonica = etiquetasCanonicas(claves)
  const resultado = new Map<string, number>()

  for (const clave of claves) {
    const etiqueta = canonica.get(clave)!
    resultado.set(etiqueta, (resultado.get(etiqueta) ?? 0) + totales.get(clave)!)
  }
  return resultado
}

/**
 * Agrupa movimientos por la partida de su comentario (ver
 * `desglosarComentario`), para tablas que muestran cada movimiento como una
 * fila propia (a diferencia de `combinarEtiquetasConPrefijoVariable`, pensada
 * para un gráfico que solo suma importes). Un movimiento solo puede
 * pertenecer a un grupo, así que si su comentario no se descompone en
 * exactamente una partida no hay forma honesta de asignarlo a una sola: en
 * ese caso se devuelve `null` para TODO el conjunto, en vez de agrupar unos
 * movimientos sí y otros no. En particular, dos movimientos sin comentario
 * reconocible no tienen por qué compartir partida solo por casualidad (p.
 * ej. "Compra en Mercadona" y "Compra en Carrefour" en la misma
 * subcategoría no son la misma partida), así que no se inventa ninguna
 * etiqueta de respaldo para ellos.
 */
export function agruparMovimientosPorPartida<
  T extends { comentario: string | null; importe: string },
>(movimientos: T[]): Map<string, T[]> | null {
  const etiquetaPorMovimiento: string[] = []
  for (const movimiento of movimientos) {
    const items = desglosarComentario(movimiento.comentario, movimiento.importe)
    if (items.length !== 1) return null
    etiquetaPorMovimiento.push(items[0]!.etiqueta)
  }

  const canonica = etiquetasCanonicas(etiquetaPorMovimiento)
  const grupos = new Map<string, T[]>()
  movimientos.forEach((movimiento, indice) => {
    const etiqueta = canonica.get(etiquetaPorMovimiento[indice]!)!
    const grupo = grupos.get(etiqueta)
    if (grupo) grupo.push(movimiento)
    else grupos.set(etiqueta, [movimiento])
  })
  return grupos
}
