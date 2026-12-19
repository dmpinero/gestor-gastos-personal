import datetime
from typing import Literal

from pydantic import BaseModel


class AdjuntoEsquema(BaseModel):
    id: int
    movimiento_id: int
    nombre_original: str
    tipo_mime: str | None
    tamanio_bytes: int
    fecha_subida: datetime.datetime


class ConteoAdjuntosEsquema(BaseModel):
    movimiento_id: int
    cantidad: int


class ResultadoFacturaEsquema(BaseModel):
    nombre_fichero: str
    estado: Literal["asociada", "sin_movimiento", "ambigua", "no_reconocida"]
    movimiento_id: int | None = None
    adjunto_id: int | None = None
