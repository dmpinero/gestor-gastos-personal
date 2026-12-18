from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Protocol


@dataclass(frozen=True)
class TicketMercadonaEncontrado:
    contenido: bytes
    nombre_original: str
    tipo_mime: str


class BuscadorTicketsMercadona(Protocol):
    """Puerto de infraestructura para localizar, en el correo del usuario, el
    ticket digital de Mercadona correspondiente a un movimiento (ver
    dominio/adjunto/almacen.py para el mismo tipo de separación)."""

    def buscar(self, fecha: date, importe: Decimal) -> TicketMercadonaEncontrado | None:
        """Devuelve el ticket cuya fecha e importe coinciden exactamente con
        los del movimiento, o None si no se encuentra ninguno."""
        ...
