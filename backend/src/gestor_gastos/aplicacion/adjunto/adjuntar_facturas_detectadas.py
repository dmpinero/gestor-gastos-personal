from dataclasses import dataclass
from typing import Literal

from gestor_gastos.aplicacion.adjunto.subir_adjunto import SubirAdjunto
from gestor_gastos.dominio.adjunto.lector_factura_pdf import LectorFacturaPdf
from gestor_gastos.dominio.movimiento.repositorio import RepositorioMovimientos

EstadoResultadoFactura = Literal["asociada", "sin_movimiento", "ambigua", "no_reconocida"]


@dataclass(frozen=True)
class ResultadoFactura:
    nombre_fichero: str
    estado: EstadoResultadoFactura
    movimiento_id: int | None = None
    adjunto_id: int | None = None


class AdjuntarFacturasDetectadas:
    """Dado un lote de PDF de factura subidos a mano por el usuario (p. ej.
    descargados de la web de un proveedor que no permite automatizar la
    descarga, ver AsociarTicketMercadona para el caso en que sí se puede vía
    Gmail), identifica a qué movimiento corresponde cada uno por fecha e
    importe exactos y se lo adjunta."""

    def __init__(
        self,
        repositorio_movimientos: RepositorioMovimientos,
        subir_adjunto: SubirAdjunto,
        lectores: list[tuple[str, LectorFacturaPdf]],
    ) -> None:
        self._repositorio_movimientos = repositorio_movimientos
        self._subir_adjunto = subir_adjunto
        self._lectores = lectores

    def ejecutar(self, ficheros: list[tuple[str, bytes]]) -> list[ResultadoFactura]:
        return [self._procesar(nombre, contenido) for nombre, contenido in ficheros]

    def _procesar(self, nombre_fichero: str, contenido: bytes) -> ResultadoFactura:
        for palabra_clave, lector in self._lectores:
            factura = lector.leer(contenido)
            if factura is None:
                continue

            candidatos = self._repositorio_movimientos.buscar_por_fecha_importe_y_descripcion(
                factura.fecha, factura.importe, palabra_clave
            )
            if len(candidatos) == 0:
                return ResultadoFactura(nombre_fichero, "sin_movimiento")
            if len(candidatos) > 1:
                return ResultadoFactura(nombre_fichero, "ambigua")

            movimiento = candidatos[0]
            adjunto = self._subir_adjunto.ejecutar(
                movimiento.id, nombre_fichero, "application/pdf", contenido
            )
            return ResultadoFactura(nombre_fichero, "asociada", movimiento.id, adjunto.id)

        return ResultadoFactura(nombre_fichero, "no_reconocida")
