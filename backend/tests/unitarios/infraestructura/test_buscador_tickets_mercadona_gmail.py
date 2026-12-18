import base64
import datetime
from decimal import Decimal

import httpx

from gestor_gastos.infraestructura.integraciones.gmail.buscador_tickets_mercadona_gmail import (
    BuscadorTicketsMercadonaGmail,
)

_FECHA = datetime.date(2026, 1, 15)
_PDF = b"contenido-pdf-de-prueba"


def _construir_buscador(
    asuntos: dict[str, str], con_adjunto: bool = True
) -> tuple[BuscadorTicketsMercadonaGmail, list[httpx.Request]]:
    """asuntos: mapa id_mensaje -> Subject. Las peticiones recibidas quedan
    registradas en la lista devuelta, para poder comprobar qué se llamó."""
    peticiones: list[httpx.Request] = []

    def manejador(request: httpx.Request) -> httpx.Response:
        peticiones.append(request)

        if request.url.host == "oauth2.googleapis.com":
            return httpx.Response(200, json={"access_token": "token-de-prueba"})

        if request.url.path == "/gmail/v1/users/me/messages":
            return httpx.Response(
                200, json={"messages": [{"id": id_mensaje} for id_mensaje in asuntos]}
            )

        if request.url.path.endswith("/attachments/adj-1"):
            return httpx.Response(200, json={"data": base64.urlsafe_b64encode(_PDF).decode()})

        id_mensaje = request.url.path.rsplit("/", 1)[-1]
        if request.url.params.get("format") == "metadata":
            return httpx.Response(
                200,
                json={"payload": {"headers": [{"name": "Subject", "value": asuntos[id_mensaje]}]}},
            )

        # format=full
        adjunto = {
            "filename": "ticket.pdf",
            "mimeType": "application/pdf",
            "body": {"attachmentId": "adj-1"},
        }
        partes = [adjunto] if con_adjunto else []
        return httpx.Response(200, json={"payload": {"parts": partes}})

    cliente = httpx.Client(transport=httpx.MockTransport(manejador))
    buscador = BuscadorTicketsMercadonaGmail("id", "secret", "refresh", cliente_http=cliente)
    return buscador, peticiones


def test_encuentra_y_descarga_el_ticket_que_coincide_en_fecha_e_importe() -> None:
    buscador, _ = _construir_buscador({"m1": "20260115 Mercadona 12,34 €"})

    ticket = buscador.buscar(_FECHA, Decimal("-12.34"))

    assert ticket is not None
    assert ticket.contenido == _PDF
    assert ticket.nombre_original == "ticket.pdf"
    assert ticket.tipo_mime == "application/pdf"


def test_importe_distinto_no_coincide() -> None:
    buscador, _ = _construir_buscador({"m1": "20260115 Mercadona 99,99 €"})

    assert buscador.buscar(_FECHA, Decimal("-12.34")) is None


def test_fecha_distinta_no_coincide() -> None:
    buscador, _ = _construir_buscador({"m1": "20260116 Mercadona 12,34 €"})

    assert buscador.buscar(_FECHA, Decimal("-12.34")) is None


def test_un_ticket_con_importe_negativo_en_el_asunto_casa_con_un_movimiento_positivo() -> None:
    # Visto en correos reales (devoluciones): el ticket trae el signo "-" en
    # el propio asunto, y el movimiento correspondiente es un ingreso.
    buscador, _ = _construir_buscador({"m1": "20260115 Mercadona -3,90 €"})

    ticket = buscador.buscar(_FECHA, Decimal("3.90"))

    assert ticket is not None


def test_sin_mensajes_devuelve_none() -> None:
    buscador, _ = _construir_buscador({})

    assert buscador.buscar(_FECHA, Decimal("-12.34")) is None


def test_asunto_con_formato_no_reconocido_no_rompe_la_busqueda() -> None:
    buscador, _ = _construir_buscador({"m1": "Un asunto cualquiera que no es de Mercadona"})

    assert buscador.buscar(_FECHA, Decimal("-12.34")) is None


def test_mensaje_sin_adjunto_devuelve_none() -> None:
    buscador, _ = _construir_buscador({"m1": "20260115 Mercadona 12,34 €"}, con_adjunto=False)

    assert buscador.buscar(_FECHA, Decimal("-12.34")) is None


def test_usa_el_token_de_acceso_refrescado_en_las_peticiones_a_la_api() -> None:
    buscador, peticiones = _construir_buscador({"m1": "20260115 Mercadona 12,34 €"})

    buscador.buscar(_FECHA, Decimal("-12.34"))

    peticiones_api = [p for p in peticiones if p.url.host != "oauth2.googleapis.com"]
    assert len(peticiones_api) > 0
    assert all(p.headers["authorization"] == "Bearer token-de-prueba" for p in peticiones_api)


def test_refresca_el_token_usando_las_credenciales_configuradas() -> None:
    buscador, peticiones = _construir_buscador({})

    buscador.buscar(_FECHA, Decimal("-12.34"))

    peticion_token = next(p for p in peticiones if p.url.host == "oauth2.googleapis.com")
    cuerpo = dict(par.split("=") for par in peticion_token.content.decode().split("&"))
    assert peticion_token.method == "POST"
    assert cuerpo["client_id"] == "id"
    assert cuerpo["client_secret"] == "secret"
    assert cuerpo["refresh_token"] == "refresh"
    assert cuerpo["grant_type"] == "refresh_token"
