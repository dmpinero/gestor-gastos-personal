import datetime
from decimal import Decimal
from pathlib import Path

from gestor_gastos.infraestructura.importacion.lector_factura_vodafone_pdf import (
    LectorFacturaVodafonePdf,
)

RUTA_FIXTURE = Path(__file__).parent.parent.parent / "fixtures" / "factura_vodafone_ejemplo.pdf"
RUTA_FIXTURE_NO_RELACIONADA = (
    Path(__file__).parent.parent.parent / "fixtures" / "movimientos_ejemplo.pdf"
)


def test_extrae_fecha_de_vencimiento_e_importe_en_negativo_de_una_factura_real() -> None:
    factura = LectorFacturaVodafonePdf().leer(RUTA_FIXTURE.read_bytes())

    assert factura is not None
    assert factura.fecha == datetime.date(2026, 12, 11)
    assert factura.importe == Decimal("-64.94")


def test_un_pdf_que_no_es_una_factura_de_vodafone_devuelve_none() -> None:
    factura = LectorFacturaVodafonePdf().leer(RUTA_FIXTURE_NO_RELACIONADA.read_bytes())

    assert factura is None


def test_un_fichero_que_no_es_un_pdf_devuelve_none() -> None:
    factura = LectorFacturaVodafonePdf().leer(b"esto no es un pdf")

    assert factura is None


def test_reconoce_el_importe_con_espacio_antes_del_simbolo_euro() -> None:
    texto = "Fecha de vencimiento: 11/12/2026\nTotal a Pagar 64,94 €"

    factura = LectorFacturaVodafonePdf()._extraer(texto)

    assert factura is not None
    assert factura.importe == Decimal("-64.94")


def test_sin_fecha_de_vencimiento_devuelve_none() -> None:
    texto = "Total a Pagar 64,94€"

    assert LectorFacturaVodafonePdf()._extraer(texto) is None


def test_sin_total_a_pagar_devuelve_none() -> None:
    texto = "Fecha de vencimiento: 11/12/2026"

    assert LectorFacturaVodafonePdf()._extraer(texto) is None
