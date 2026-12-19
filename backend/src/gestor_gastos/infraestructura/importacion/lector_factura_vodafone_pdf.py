import io
import re
from datetime import date
from decimal import Decimal, InvalidOperation

import pdfplumber

from gestor_gastos.dominio.adjunto.lector_factura_pdf import FacturaDetectada

_PATRON_FECHA_VENCIMIENTO = re.compile(r"Fecha de vencimiento:\s*(\d{2})/(\d{2})/(\d{4})")
_PATRON_TOTAL_A_PAGAR = re.compile(r"Total a Pagar\s*([\d.,]+)\s*€")


def _a_decimal(texto: str) -> Decimal | None:
    try:
        return Decimal(texto.replace(".", "").replace(",", "."))
    except InvalidOperation:
        return None


class LectorFacturaVodafonePdf:
    """Adaptador de LectorFacturaPdf para las facturas de Vodafone
    (descargadas a mano por el usuario desde la App/web "Mi Vodafone": no
    hay API pública para automatizar esa descarga). El importe de la
    factura se devuelve en negativo, listo para compararlo con el de un
    Movimiento (un recibo es un gasto)."""

    def leer(self, contenido: bytes) -> FacturaDetectada | None:
        try:
            with pdfplumber.open(io.BytesIO(contenido)) as pdf:
                texto = "\n".join(pagina.extract_text() or "" for pagina in pdf.pages)
        except Exception:
            return None
        return self._extraer(texto)

    def _extraer(self, texto: str) -> FacturaDetectada | None:
        coincidencia_fecha = _PATRON_FECHA_VENCIMIENTO.search(texto)
        coincidencia_importe = _PATRON_TOTAL_A_PAGAR.search(texto)
        if coincidencia_fecha is None or coincidencia_importe is None:
            return None

        dia, mes, anio = coincidencia_fecha.groups()
        importe = _a_decimal(coincidencia_importe.group(1))
        if importe is None:
            return None

        return FacturaDetectada(fecha=date(int(anio), int(mes), int(dia)), importe=-importe)
