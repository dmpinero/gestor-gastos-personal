// useGrouping: 'always' es necesario de forma explícita porque, sin él, el
// motor (Node y Chrome observados) deja de agrupar por millares justo entre
// 1.000 y 9.999,99 (p. ej. 1766.61 -> "1766,61 €" en vez de "1.766,61 €"),
// pese a que el valor por defecto de la propia especificación ECMA-402 ya
// es "auto" (equivalente a agrupar siempre salvo "compact"): es un fallo del
// motor con el locale es-ES + style "currency", no de esta función.
const formateadorImporte = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: true,
})

export function formatearImporte(importe: string | number): string {
  return formateadorImporte.format(Number(importe))
}

/** Clases de color para un importe: verde si es positivo, rojo si es negativo, ninguna si es cero. */
export function claseColorImporte(importe: string | number): string {
  const valor = Number(importe)
  if (valor > 0) return 'text-success dark:text-emerald-500'
  if (valor < 0) return 'text-destructive'
  return ''
}

/**
 * Fondo suave para teñir la fila entera de un registro según el signo de su
 * importe (el texto de la celda Importe se deja sin colorear: combinar texto
 * y fondo del mismo tono no llega al contraste WCAG AA de 4.5:1 exigido por
 * los tests de accesibilidad de este proyecto — el fondo ya es señal
 * suficiente). Lleva "!" (!important) porque TableBody ya aplica su propio
 * rayado de cebra en las filas pares (`[&_tr:nth-child(even)]:bg-muted/30`),
 * cuyo selector compuesto tiene más especificidad CSS que una clase simple y
 * lo sobrescribiría en la mitad de las filas si no se fuerza aquí.
 */
export function claseFondoImporte(importe: string | number): string {
  const valor = Number(importe)
  if (valor > 0) return '!bg-success/10'
  if (valor < 0) return '!bg-destructive/10'
  return ''
}

const formateadorPorcentaje = new Intl.NumberFormat('es-ES', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/**
 * Porcentaje que supone `valor` sobre `total`, en valor absoluto (para que
 * el signo de gastos/ingresos no afecte al cálculo). Devuelve null si
 * `total` es cero, al no haber base sobre la que calcular un porcentaje.
 */
export function formatearPorcentaje(valor: number, total: number): string | null {
  if (total === 0) return null
  return formateadorPorcentaje.format(Math.abs(valor) / Math.abs(total))
}

export function formatearFecha(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-')
  return `${dia}/${mes}/${anio}`
}

const formateadorPeriodo = new Intl.DateTimeFormat('es-ES', { month: 'short', year: 'numeric' })

/** Convierte un periodo "AAAA-MM" en una etiqueta legible, p. ej. "ene 2026". */
export function formatearPeriodo(periodo: string): string {
  const anio = Number(periodo.slice(0, 4))
  const mes = Number(periodo.slice(5, 7))
  return formateadorPeriodo.format(new Date(anio, mes - 1, 1))
}

/**
 * Marca temporal para nombres de fichero exportados: "ddmmaaaa_hhmmss" en
 * hora local (sin separadores dentro de cada bloque, para que el nombre sea
 * válido como nombre de fichero en cualquier sistema operativo).
 */
export function formatearMarcaTemporalFichero(fecha: Date = new Date()): string {
  const dosDigitos = (n: number): string => String(n).padStart(2, '0')
  const dia = dosDigitos(fecha.getDate())
  const mes = dosDigitos(fecha.getMonth() + 1)
  const anio = fecha.getFullYear()
  const horas = dosDigitos(fecha.getHours())
  const minutos = dosDigitos(fecha.getMinutes())
  const segundos = dosDigitos(fecha.getSeconds())
  return `${dia}${mes}${anio}_${horas}${minutos}${segundos}`
}
