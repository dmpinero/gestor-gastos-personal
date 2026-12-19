import datetime
from decimal import Decimal

from gestor_gastos.aplicacion.adjunto.adjuntar_facturas_detectadas import (
    AdjuntarFacturasDetectadas,
    ResultadoFactura,
)
from gestor_gastos.aplicacion.adjunto.subir_adjunto import SubirAdjunto
from gestor_gastos.dominio.adjunto.lector_factura_pdf import FacturaDetectada
from gestor_gastos.dominio.movimiento.entidades import Movimiento
from tests.unitarios.aplicacion.dobles import (
    AlmacenAdjuntosFalso,
    RepositorioAdjuntosFalso,
    RepositorioMovimientosFalso,
)

_FECHA = datetime.date(2026, 12, 11)
_IMPORTE = Decimal("-64.94")


class _LectorFacturaFalso:
    """Devuelve siempre la misma FacturaDetectada (o None), independientemente
    del contenido recibido: en estos tests lo relevante es el resultado del
    emparejamiento posterior, no el parseo del PDF en sí (eso lo cubre
    test_lector_factura_vodafone_pdf.py)."""

    def __init__(self, factura: FacturaDetectada | None) -> None:
        self._factura = factura

    def leer(self, contenido: bytes) -> FacturaDetectada | None:
        return self._factura


def _construir_caso_de_uso(lector: _LectorFacturaFalso | None):
    repo_movimientos = RepositorioMovimientosFalso()
    repo_adjuntos = RepositorioAdjuntosFalso()
    almacen = AlmacenAdjuntosFalso()
    subir_adjunto = SubirAdjunto(repo_movimientos, repo_adjuntos, almacen)
    lectores = [("VODAFONE", lector)] if lector is not None else []
    return (
        AdjuntarFacturasDetectadas(repo_movimientos, subir_adjunto, lectores),
        repo_movimientos,
        repo_adjuntos,
    )


def _crear_movimiento(
    repo_movimientos: RepositorioMovimientosFalso,
    fecha_valor: datetime.date = _FECHA,
    importe: Decimal = _IMPORTE,
    descripcion: str = "Recibo VODAFONE",
) -> Movimiento:
    return repo_movimientos.crear(
        Movimiento(
            cuenta_id=1,
            categoria_id=1,
            fecha_valor=fecha_valor,
            descripcion=descripcion,
            importe=importe,
            saldo=Decimal("1000.00"),
        )
    )


def test_un_unico_movimiento_coincidente_se_asocia() -> None:
    lector = _LectorFacturaFalso(FacturaDetectada(fecha=_FECHA, importe=_IMPORTE))
    caso_de_uso, repo_movimientos, repo_adjuntos = _construir_caso_de_uso(lector)
    movimiento = _crear_movimiento(repo_movimientos)

    resultados = caso_de_uso.ejecutar([("factura.pdf", b"contenido-pdf")])

    adjuntos = repo_adjuntos.listar_por_movimiento(movimiento.id)
    assert len(adjuntos) == 1
    assert adjuntos[0].nombre_original == "factura.pdf"
    assert resultados == [
        ResultadoFactura("factura.pdf", "asociada", movimiento.id, adjuntos[0].id)
    ]


def test_sin_movimiento_coincidente_no_adjunta_nada() -> None:
    lector = _LectorFacturaFalso(FacturaDetectada(fecha=_FECHA, importe=_IMPORTE))
    caso_de_uso, _, _ = _construir_caso_de_uso(lector)

    resultados = caso_de_uso.ejecutar([("factura.pdf", b"contenido-pdf")])

    assert resultados == [ResultadoFactura("factura.pdf", "sin_movimiento")]


def test_varios_movimientos_coincidentes_es_ambigua_y_no_adjunta_nada() -> None:
    lector = _LectorFacturaFalso(FacturaDetectada(fecha=_FECHA, importe=_IMPORTE))
    caso_de_uso, repo_movimientos, repo_adjuntos = _construir_caso_de_uso(lector)
    primero = _crear_movimiento(repo_movimientos)
    _crear_movimiento(repo_movimientos)

    resultados = caso_de_uso.ejecutar([("factura.pdf", b"contenido-pdf")])

    assert resultados == [ResultadoFactura("factura.pdf", "ambigua")]
    assert repo_adjuntos.listar_por_movimiento(primero.id) == []


def test_pdf_no_reconocido_por_ningun_lector() -> None:
    lector = _LectorFacturaFalso(None)
    caso_de_uso, _, _ = _construir_caso_de_uso(lector)

    resultados = caso_de_uso.ejecutar([("factura.pdf", b"contenido-pdf")])

    assert resultados == [ResultadoFactura("factura.pdf", "no_reconocida")]


def test_procesa_cada_fichero_del_lote_de_forma_independiente() -> None:
    fecha_noviembre = datetime.date(2026, 11, 10)
    importe_noviembre = Decimal("-49.69")

    class _LectorFacturaPorContenido:
        def leer(self, contenido: bytes) -> FacturaDetectada | None:
            if contenido == b"diciembre":
                return FacturaDetectada(fecha=_FECHA, importe=_IMPORTE)
            return FacturaDetectada(fecha=fecha_noviembre, importe=importe_noviembre)

    repo_movimientos = RepositorioMovimientosFalso()
    repo_adjuntos = RepositorioAdjuntosFalso()
    subir_adjunto = SubirAdjunto(repo_movimientos, repo_adjuntos, AlmacenAdjuntosFalso())
    caso_de_uso = AdjuntarFacturasDetectadas(
        repo_movimientos, subir_adjunto, [("VODAFONE", _LectorFacturaPorContenido())]
    )
    movimiento_diciembre = _crear_movimiento(repo_movimientos)
    movimiento_noviembre = _crear_movimiento(
        repo_movimientos, fecha_valor=fecha_noviembre, importe=importe_noviembre
    )

    resultados = caso_de_uso.ejecutar(
        [("diciembre.pdf", b"diciembre"), ("noviembre.pdf", b"noviembre")]
    )

    adjunto_diciembre = repo_adjuntos.listar_por_movimiento(movimiento_diciembre.id)[0]
    adjunto_noviembre = repo_adjuntos.listar_por_movimiento(movimiento_noviembre.id)[0]
    assert resultados == [
        ResultadoFactura(
            "diciembre.pdf", "asociada", movimiento_diciembre.id, adjunto_diciembre.id
        ),
        ResultadoFactura(
            "noviembre.pdf", "asociada", movimiento_noviembre.id, adjunto_noviembre.id
        ),
    ]
