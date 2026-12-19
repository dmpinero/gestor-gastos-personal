# Importar

**Ruta:** `/importar` · **Icono en el menú:** flecha hacia arriba (índigo)

## Qué es

Sube extractos bancarios en Excel o PDF para dar de alta movimientos en
bloque, sin introducirlos a mano uno a uno en [Movimientos](02-movimientos.md).
También permite dar de alta de golpe los conceptos previstos del
[Resumen anual](05-resumen-anual.md) a partir de un Excel.

![Pantalla de Importar](capturas/03-importar-general.jpg)

## Qué puedes hacer aquí

### Importar movimientos

Arrastra (o selecciona haciendo clic) uno o varios ficheros `.xls`, `.xlsx`
o `.pdf` — se pueden mezclar formatos en la misma subida. Al pulsar
**"Importar"**:

- **Excel**: antes de confirmar nada, se abre una ventana de revisión fila
  a fila. Si alguna descripción coincide con una asociación por descripción
  ya configurada (ver [Gestión → Asociar conceptos](09-gestion-asociar-conceptos.md)),
  la categoría/subcategoría se propone automáticamente (marcada con un
  icono), pero siempre editable antes de confirmar. En las filas de
  Mercadona aparece además un checkbox "Ticket" (marcado por defecto): si se
  deja marcado, al confirmar se busca en Gmail el ticket digital de esa
  compra (por fecha e importe) y se adjunta automáticamente al movimiento.
- **PDF**: se procesa directamente (no tiene columna de categoría propia en
  el origen, así que la categoría se propone automáticamente por
  descripción sin paso de revisión previo).

Tras importar con éxito, aparece un resumen con cuántos movimientos se
dieron de alta y cuántos se omitieron por estar ya duplicados (misma
cuenta, fecha e importe). Si hay duplicados dudosos, se abre una
comparación lado a lado para decidir caso a caso: el movimiento del
fichero frente al ya existente, con iconos para editar este último y ver
su comentario (si tiene).

### Importar conceptos previstos

Arrastra uno o varios Excel con columnas **Categoría**, **Subcategoría**,
**Periodicidad** e **Importe previsto**, para dar de alta de una vez varios
conceptos del Resumen anual (en vez de crearlos uno a uno desde esa
pantalla).

### Adjuntar facturas

Para facturas que no llegan por email y solo se pueden descargar entrando
con usuario y contraseña en la web del proveedor (p. ej. Vodafone): las
descargas tú a mano y aquí arrastras una o varias de golpe. Por cada PDF
subido, se busca el movimiento cuya fecha e importe coincidan exactamente
con los de la factura y se le adjunta automáticamente; si no hay ninguno,
hay varios o el PDF no tiene el formato de un proveedor soportado, se
indica en el resultado para revisarlo a mano.

## Notas

- Las categorías y subcategorías que no existan todavía se crean
  automáticamente al importar (tanto en movimientos como en conceptos
  previstos).
- Los movimientos importados desde PDF quedan marcados como tales (icono
  en la tabla de Movimientos), para poder revisar después la categoría que
  se les asignó automáticamente.
