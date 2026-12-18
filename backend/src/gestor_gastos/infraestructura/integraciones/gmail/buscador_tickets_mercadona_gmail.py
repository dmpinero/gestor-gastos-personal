import base64
import re
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

import httpx

from gestor_gastos.dominio.adjunto.buscador_tickets_mercadona import TicketMercadonaEncontrado

_URL_TOKEN = "https://oauth2.googleapis.com/token"  # nosec B105
_URL_API = "https://gmail.googleapis.com/gmail/v1/users/me"

# "20261217 Mercadona 31,76 €" / "20260328 Mercadona -3,90 €": formato
# estable del asunto de "Ticket Digital Mercadona" (validado a mano sobre
# 84 correos reales, de dic-2025 a dic-2026).
_PATRON_ASUNTO = re.compile(r"^(\d{8}) Mercadona (-?[\d.,]+)\s*€$")


@dataclass(frozen=True)
class _CredencialesGmail:
    client_id: str
    client_secret: str
    refresh_token: str


class BuscadorTicketsMercadonaGmail:
    """Implementación de BuscadorTicketsMercadona contra la Gmail API, usando
    un refresh_token de larga duración obtenido una única vez fuera de la
    aplicación (ver docs/manual-usuario u ADR correspondiente)."""

    def __init__(
        self,
        client_id: str,
        client_secret: str,
        refresh_token: str,
        cliente_http: httpx.Client | None = None,
    ) -> None:
        self._credenciales = _CredencialesGmail(client_id, client_secret, refresh_token)
        # Inyectable para los tests (con un transport falso); en producción
        # se crea y se cierra uno nuevo en cada búsqueda (ver buscar()).
        self._cliente_http_inyectado = cliente_http

    def buscar(self, fecha: date, importe: Decimal) -> TicketMercadonaEncontrado | None:
        if self._cliente_http_inyectado is not None:
            return self._buscar_con_cliente(self._cliente_http_inyectado, fecha, importe)
        with httpx.Client(timeout=15) as cliente:
            return self._buscar_con_cliente(cliente, fecha, importe)

    def _buscar_con_cliente(
        self, cliente: httpx.Client, fecha: date, importe: Decimal
    ) -> TicketMercadonaEncontrado | None:
        token_acceso = self._refrescar_token_acceso(cliente)
        cabeceras = {"Authorization": f"Bearer {token_acceso}"}

        id_mensaje = self._buscar_mensaje_coincidente(cliente, cabeceras, fecha, importe)
        if id_mensaje is None:
            return None

        return self._descargar_adjunto(cliente, cabeceras, id_mensaje)

    def _refrescar_token_acceso(self, cliente: httpx.Client) -> str:
        respuesta = cliente.post(
            _URL_TOKEN,
            data={
                "client_id": self._credenciales.client_id,
                "client_secret": self._credenciales.client_secret,
                "refresh_token": self._credenciales.refresh_token,
                "grant_type": "refresh_token",
            },
        )
        respuesta.raise_for_status()
        return respuesta.json()["access_token"]

    def _buscar_mensaje_coincidente(
        self,
        cliente: httpx.Client,
        cabeceras: dict[str, str],
        fecha: date,
        importe: Decimal,
    ) -> str | None:
        # Ventana amplia (el filtro de Gmail es por fecha de recepción, que
        # puede no coincidir exactamente con fecha_valor del movimiento): el
        # emparejamiento real y exacto lo hace _asunto_coincide sobre la
        # fecha que trae el propio asunto del correo.
        parametros = {
            "q": (
                '"Ticket Digital Mercadona" '
                f"after:{(fecha - timedelta(days=1)).strftime('%Y/%m/%d')} "
                f"before:{(fecha + timedelta(days=2)).strftime('%Y/%m/%d')}"
            ),
        }
        respuesta = cliente.get(f"{_URL_API}/messages", headers=cabeceras, params=parametros)
        respuesta.raise_for_status()
        mensajes = respuesta.json().get("messages", [])

        for mensaje in mensajes:
            id_mensaje = mensaje["id"]
            asunto = self._obtener_asunto(cliente, cabeceras, id_mensaje)
            if asunto is not None and self._asunto_coincide(asunto, fecha, importe):
                return id_mensaje
        return None

    def _obtener_asunto(
        self, cliente: httpx.Client, cabeceras: dict[str, str], id_mensaje: str
    ) -> str | None:
        respuesta = cliente.get(
            f"{_URL_API}/messages/{id_mensaje}",
            headers=cabeceras,
            params={"format": "metadata", "metadataHeaders": "Subject"},
        )
        respuesta.raise_for_status()
        for cabecera in respuesta.json().get("payload", {}).get("headers", []):
            if cabecera.get("name") == "Subject":
                return cabecera.get("value")
        return None

    def _asunto_coincide(self, asunto: str, fecha: date, importe: Decimal) -> bool:
        coincidencia = _PATRON_ASUNTO.match(asunto.strip())
        if coincidencia is None:
            return False

        fecha_texto, importe_texto = coincidencia.groups()
        try:
            fecha_asunto = date(int(fecha_texto[0:4]), int(fecha_texto[4:6]), int(fecha_texto[6:8]))
            # El importe del ticket es el positivo del gasto: el del
            # movimiento es su negativo (validado a mano sobre datos reales,
            # incluidas devoluciones con signo negativo en el propio asunto).
            importe_ticket = Decimal(importe_texto.replace(".", "").replace(",", "."))
        except (ValueError, InvalidOperation):
            return False

        return fecha_asunto == fecha and -importe_ticket == importe

    def _descargar_adjunto(
        self, cliente: httpx.Client, cabeceras: dict[str, str], id_mensaje: str
    ) -> TicketMercadonaEncontrado | None:
        respuesta = cliente.get(
            f"{_URL_API}/messages/{id_mensaje}", headers=cabeceras, params={"format": "full"}
        )
        respuesta.raise_for_status()
        partes = respuesta.json().get("payload", {}).get("parts", []) or []
        parte_adjunto = next(
            (p for p in partes if p.get("filename") and p.get("body", {}).get("attachmentId")),
            None,
        )
        if parte_adjunto is None:
            return None

        id_adjunto = parte_adjunto["body"]["attachmentId"]
        respuesta_adjunto = cliente.get(
            f"{_URL_API}/messages/{id_mensaje}/attachments/{id_adjunto}", headers=cabeceras
        )
        respuesta_adjunto.raise_for_status()
        contenido = base64.urlsafe_b64decode(respuesta_adjunto.json()["data"])

        return TicketMercadonaEncontrado(
            contenido=contenido,
            nombre_original=parte_adjunto["filename"],
            tipo_mime=parte_adjunto.get("mimeType") or "application/pdf",
        )
