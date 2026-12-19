import type { ItemDistribucion } from '@/componentes/compartido/GraficoCircularDistribucion.vue'
import { formatearImporte, formatearPorcentaje } from './formato'

const ANCHO = 640
const ALTO_CABECERA = 44
const ALTO_FILA_LEYENDA = 26
const RADIO = 70
const CENTRO_X = 100
const PADDING = 16

// Mismo reparto de color por índice que GraficoCircularDistribucion.vue (no
// se extrae a un helper compartido: cada gráfico de este proyecto resuelve
// su propia geometría e idéntico criterio de color).
function colorPorIndice(indice: number, total: number): string {
  const matiz = Math.round((indice * 360) / Math.max(1, total))
  return `hsl(${matiz}, 65%, 55%)`
}

/**
 * Dibuja, en un lienzo nuevo, la misma distribución que
 * GraficoCircularDistribucion.vue (título + círculo + leyenda), para poder
 * adjuntarla como imagen a una exportación (ver exportarTabla.ts). A
 * diferencia de una captura de pantalla (p. ej. con html2canvas, descartado
 * por no ser fiable con los `Teleport` de los diálogos de esta app), esto
 * dibuja directamente a partir de los datos: siempre funciona, sea cual sea
 * el estado del resto de la página.
 */
export async function dibujarGraficoCircular(
  titulo: string,
  items: ItemDistribucion[],
): Promise<Blob> {
  const ordenados = [...items].filter((item) => item.total > 0).sort((a, b) => b.total - a.total)
  const total = ordenados.reduce((suma, item) => suma + item.total, 0)
  const contenidoDesdeY = ALTO_CABECERA + PADDING
  const altoNecesarioParaElCirculo = contenidoDesdeY + 2 * RADIO + PADDING
  const altoNecesarioParaLaLeyenda =
    contenidoDesdeY + ordenados.length * ALTO_FILA_LEYENDA + PADDING
  const alto = Math.max(altoNecesarioParaElCirculo, altoNecesarioParaLaLeyenda)

  const lienzo = document.createElement('canvas')
  lienzo.width = ANCHO
  lienzo.height = alto
  const ctx = lienzo.getContext('2d')!

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, ANCHO, alto)

  ctx.fillStyle = '#0f172a'
  ctx.font = 'bold 16px sans-serif'
  ctx.fillText(titulo, PADDING, ALTO_CABECERA / 2 + 6)

  const centroY = contenidoDesdeY + RADIO
  if (total > 0) {
    if (ordenados.length === 1) {
      ctx.fillStyle = colorPorIndice(0, 1)
      ctx.beginPath()
      ctx.arc(CENTRO_X, centroY, RADIO, 0, 2 * Math.PI)
      ctx.fill()
    } else {
      let anguloAcumulado = -Math.PI / 2
      ordenados.forEach((item, indice) => {
        const anguloFin = anguloAcumulado + (item.total / total) * 2 * Math.PI
        ctx.fillStyle = colorPorIndice(indice, ordenados.length)
        ctx.beginPath()
        ctx.moveTo(CENTRO_X, centroY)
        ctx.arc(CENTRO_X, centroY, RADIO, anguloAcumulado, anguloFin)
        ctx.closePath()
        ctx.fill()
        anguloAcumulado = anguloFin
      })
    }
  }

  const xLeyenda = CENTRO_X + RADIO + 40
  let yLeyenda = contenidoDesdeY + ALTO_FILA_LEYENDA / 2 + 4
  ordenados.forEach((item, indice) => {
    ctx.fillStyle = colorPorIndice(indice, ordenados.length)
    ctx.beginPath()
    ctx.arc(xLeyenda, yLeyenda - 4, 5, 0, 2 * Math.PI)
    ctx.fill()

    ctx.fillStyle = '#0f172a'
    ctx.font = '13px sans-serif'
    ctx.fillText(item.nombre, xLeyenda + 14, yLeyenda)

    const textoImporte = `${formatearImporte(item.total)}   ${formatearPorcentaje(item.total, total) ?? ''}`
    ctx.fillStyle = '#64748b'
    ctx.textAlign = 'right'
    ctx.fillText(textoImporte, ANCHO - PADDING, yLeyenda)
    ctx.textAlign = 'left'

    yLeyenda += ALTO_FILA_LEYENDA
  })

  return new Promise((resolver) => lienzo.toBlob((blob) => resolver(blob!), 'image/png'))
}
