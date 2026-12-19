from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Protocol


@dataclass(frozen=True)
class FacturaDetectada:
    fecha: date
    importe: Decimal


class LectorFacturaPdf(Protocol):
    """Puerto de infraestructura para extraer, de un PDF de factura subido a
    mano por el usuario, la fecha e importe del movimiento bancario que
    debería generar (ver aplicacion/adjunto/adjuntar_facturas_detectadas.py,
    que es quien busca ese movimiento y le adjunta el PDF)."""

    def leer(self, contenido: bytes) -> FacturaDetectada | None:
        """None si el PDF no tiene el formato reconocido por este lector
        (nunca lanza una excepción por eso: es la señal de "prueba con el
        siguiente lector")."""
        ...
