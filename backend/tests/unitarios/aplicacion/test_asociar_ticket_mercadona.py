import datetime
from decimal import Decimal

from gestor_gastos.aplicacion.adjunto.asociar_ticket_mercadona import AsociarTicketMercadona
from gestor_gastos.aplicacion.adjunto.subir_adjunto import SubirAdjunto
from gestor_gastos.dominio.adjunto.buscador_tickets_mercadona import TicketMercadonaEncontrado
from gestor_gastos.dominio.movimiento.entidades import Movimiento
from tests.unitarios.aplicacion.dobles import (
    AlmacenAdjuntosFalso,
    RepositorioAdjuntosFalso,
    RepositorioMovimientosFalso,
)

_FECHA = datetime.date(2026, 1, 15)
_IMPORTE = Decimal("-12.34")


class _BuscadorTicketsMercadonaFalso:
    def __init__(self, ticket: TicketMercadonaEncontrado | None) -> None:
        self._ticket = ticket
        self.llamadas: list[tuple[datetime.date, Decimal]] = []

    def buscar(self, fecha: datetime.date, importe: Decimal) -> TicketMercadonaEncontrado | None:
        self.llamadas.append((fecha, importe))
        return self._ticket


def _movimiento_creado(repo_movimientos: RepositorioMovimientosFalso) -> Movimiento:
    return repo_movimientos.crear(
        Movimiento(
            cuenta_id=1,
            categoria_id=1,
            fecha_valor=_FECHA,
            descripcion="MERCADONA",
            importe=_IMPORTE,
            saldo=Decimal("970.00"),
        )
    )


def _construir_caso_de_uso(buscador: _BuscadorTicketsMercadonaFalso):
    repo_movimientos = RepositorioMovimientosFalso()
    repo_adjuntos = RepositorioAdjuntosFalso()
    almacen = AlmacenAdjuntosFalso()
    subir_adjunto = SubirAdjunto(repo_movimientos, repo_adjuntos, almacen)
    return (
        AsociarTicketMercadona(buscador, subir_adjunto),
        repo_movimientos,
        repo_adjuntos,
        almacen,
    )


def test_cuando_hay_ticket_lo_adjunta_y_devuelve_true() -> None:
    ticket = TicketMercadonaEncontrado(
        contenido=b"contenido-pdf", nombre_original="ticket.pdf", tipo_mime="application/pdf"
    )
    buscador = _BuscadorTicketsMercadonaFalso(ticket)
    caso_de_uso, repo_movimientos, repo_adjuntos, almacen = _construir_caso_de_uso(buscador)
    movimiento = _movimiento_creado(repo_movimientos)

    encontrado = caso_de_uso.ejecutar(movimiento.id, _FECHA, _IMPORTE)

    assert encontrado is True
    adjuntos = repo_adjuntos.listar_por_movimiento(movimiento.id)
    assert len(adjuntos) == 1
    assert adjuntos[0].nombre_original == "ticket.pdf"
    assert almacen.leer(adjuntos[0].nombre_almacenado) == b"contenido-pdf"


def test_cuando_no_hay_ticket_no_adjunta_nada_y_devuelve_false() -> None:
    buscador = _BuscadorTicketsMercadonaFalso(None)
    caso_de_uso, repo_movimientos, repo_adjuntos, _ = _construir_caso_de_uso(buscador)
    movimiento = _movimiento_creado(repo_movimientos)

    encontrado = caso_de_uso.ejecutar(movimiento.id, _FECHA, _IMPORTE)

    assert encontrado is False
    assert repo_adjuntos.listar_por_movimiento(movimiento.id) == []


def test_busca_con_la_fecha_y_el_importe_del_movimiento() -> None:
    buscador = _BuscadorTicketsMercadonaFalso(None)
    caso_de_uso, repo_movimientos, _, _ = _construir_caso_de_uso(buscador)
    movimiento = _movimiento_creado(repo_movimientos)

    caso_de_uso.ejecutar(movimiento.id, _FECHA, _IMPORTE)

    assert buscador.llamadas == [(_FECHA, _IMPORTE)]
