import { descargarBlob } from './descargas'

// El ancho y el alto de un PNG viven en bytes fijos de la cabecera (chunk
// IHDR): no hace falta decodificar la imagen para leerlos, lo que evita
// depender de una API de imágenes (createImageBitmap/Image) que no está
// disponible en todos los entornos (p. ej. en los tests, con jsdom).
async function dimensionesDePng(imagen: Blob): Promise<{ ancho: number; alto: number }> {
  const cabecera = new DataView(await imagen.slice(16, 24).arrayBuffer())
  return { ancho: cabecera.getUint32(0), alto: cabecera.getUint32(4) }
}

// exceljs espera el "data:" URL completo (le quita él mismo la cabecera
// antes de la coma), no solo el payload en base64.
function base64DeImagen(imagen: Blob): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader()
    lector.onload = () => resolver(lector.result as string)
    lector.onerror = () => rechazar(lector.error)
    lector.readAsDataURL(imagen)
  })
}

// exceljs y jspdf (+ jspdf-autotable) son librerías pesadas que solo hacen
// falta al pulsar "exportar"; se cargan con import() dinámico para que no
// engorden el paquete principal de la aplicación en cada visita.
export async function exportarTablaExcel(
  nombreFichero: string,
  columnas: string[],
  filas: (string | number)[][],
  // Imagen PNG a adjuntar a la derecha de los resultados (p. ej. la captura
  // del desglose por concepto, ver ModalListaMovimientos.vue).
  imagenDesglose?: Blob | null,
): Promise<void> {
  const { default: excelJS } = await import('exceljs')
  const libro = new excelJS.Workbook()
  const hoja = libro.addWorksheet('Datos')
  hoja.addRow(columnas).font = { bold: true }
  for (const fila of filas) hoja.addRow(fila)
  hoja.columns.forEach((columna) => {
    columna.width = 22
  })

  // Si la pantalla tiene un desglose por concepto disponible, se adjunta su
  // captura como imagen a la derecha de los resultados (no solo en la
  // tabla), para no perder esa vista al exportar.
  if (imagenDesglose) {
    const idImagen = libro.addImage({
      base64: await base64DeImagen(imagenDesglose),
      extension: 'png',
    })
    const { ancho, alto } = await dimensionesDePng(imagenDesglose)
    hoja.addImage(idImagen, {
      tl: { col: columnas.length + 1, row: 0 },
      ext: { width: ancho, height: alto },
    })
  }

  const buffer = await libro.xlsx.writeBuffer()
  descargarBlob(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    nombreFichero,
  )
}

export async function exportarTablaPDF(
  nombreFichero: string,
  titulo: string,
  columnas: string[],
  filas: (string | number)[][],
): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const documento = new jsPDF()
  documento.setFontSize(14)
  documento.text(titulo, 14, 15)
  autoTable(documento, { head: [columnas], body: filas, startY: 20 })
  documento.save(nombreFichero)
}
