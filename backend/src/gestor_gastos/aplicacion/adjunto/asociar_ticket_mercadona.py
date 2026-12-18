from datetime import date
from decimal import Decimal

from gestor_gastos.aplicacion.adjunto.subir_adjunto import SubirAdjunto
from gestor_gastos.dominio.adjunto.buscador_tickets_mercadona import BuscadorTicketsMercadona


class AsociarTicketMercadona:
    """Busca en Gmail el ticket digital de Mercadona de un movimiento y, si
    existe, lo adjunta (ver ImportarMovimientosExcel.ejecutar, que es quien
    decide, fila a fila, si procede llamar a esto)."""

    def __init__(
        self,
        buscador: BuscadorTicketsMercadona,
        subir_adjunto: SubirAdjunto,
    ) -> None:
        self._buscador = buscador
        self._subir_adjunto = subir_adjunto

    def ejecutar(self, movimiento_id: int, fecha: date, importe: Decimal) -> bool:
        """True si se encontró y asoció un ticket; False si no había ninguno."""
        ticket = self._buscador.buscar(fecha, importe)
        if ticket is None:
            return False

        self._subir_adjunto.ejecutar(
            movimiento_id, ticket.nombre_original, ticket.tipo_mime, ticket.contenido
        )
        return True
