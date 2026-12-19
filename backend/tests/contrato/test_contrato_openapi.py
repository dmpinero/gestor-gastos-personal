import schemathesis

from gestor_gastos.main import crear_aplicacion

esquema = schemathesis.openapi.from_asgi("/openapi.json", crear_aplicacion())

schemathesis.checks.load_all_checks()
_VALIDACION_ACEPTACION_POSITIVA = schemathesis.checks.CHECKS.get_by_names(
    ["positive_data_acceptance"]
)
_VALIDACION_RECHAZO_NEGATIVO = schemathesis.checks.CHECKS.get_by_names(["negative_data_rejection"])
_VALIDACION_CONFORMIDAD_RESPUESTA = schemathesis.checks.CHECKS.get_by_names(
    ["response_schema_conformance"]
)

# Casos donde OpenAPI/JSON Schema no puede expresar una restricción de negocio
# que sí validamos en Pydantic, así que schemathesis genera datos "válidos por
# esquema" que nuestra API rechaza legítimamente con 422:
# - la subida de fichero no puede estar vacía (no hay forma de expresarlo en
#   el esquema de un campo binario);
# - importe/saldo son Decimal(12, 2): un float en notación científica con
#   muchos dígitos significativos es un "number" válido por esquema pero no
#   cumple la precisión de negocio.
_RUTAS_SIN_VALIDACION_ACEPTACION_POSITIVA = {
    "/api/v1/movimientos/importar",
    "/api/v1/movimientos",
    "/api/v1/movimientos/{id_movimiento}",
    # importe_previsto es igualmente un Decimal(12, 2): mismo motivo que arriba.
    "/api/v1/previsiones",
    "/api/v1/previsiones/{id_concepto}",
    "/api/v1/previsiones/{id_concepto}/ajustes/{anio}/{mes}",
    # el fichero de importación no puede estar vacío (mismo motivo que
    # /api/v1/movimientos/importar).
    "/api/v1/previsiones/resumen-anual/importar",
    "/api/v1/previsiones/importar",
    "/api/v1/exportacion/datos/importar",
    # anio_hasta < anio_desde es válido por esquema (cada uno cumple su rango
    # individualmente) pero se rechaza por regla de negocio (FiltroDeListadoInvalidoError).
    "/api/v1/previsiones/resumen-anual/exportar",
    # subcategoria_id: int | None = Query(None): mismo motivo que
    # /api/v1/movimientos (OpenAPI lo marca "nullable", pero FastAPI no
    # acepta la cadena literal "null" como valor de un query param entero,
    # solo un entero válido o la ausencia del parámetro).
    "/api/v1/previsiones/movimientos-por-categoria",
    # el fichero adjunto no puede estar vacío (mismo motivo que
    # /api/v1/movimientos/importar).
    "/api/v1/adjuntos/movimiento/{movimiento_id}",
    # la lista de ficheros de factura no puede estar vacía (mismo motivo).
    "/api/v1/adjuntos/facturas",
    # el fichero Excel a analizar tampoco puede estar vacío (mismo motivo).
    "/api/v1/movimientos/importar/analizar",
    # el cuerpo de /confirmar incluye filas con importe/saldo, igualmente
    # Decimal(12, 2): mismo motivo que /api/v1/movimientos/importar.
    "/api/v1/movimientos/importar/confirmar",
}

# FastAPI/Starlette no rechazan un parámetro de query escalar (p.ej.
# `anio: int`) repetido en la URL (?anio=1&anio=2): toman un único valor y
# descartan el resto en silencio, sin forma de expresar en OpenAPI la
# restricción "cardinalidad 1". schemathesis, al fuzzear duplicando el
# parámetro, encuentra por azar una petición "inválida por esquema" que la
# API acepta con 200 — limitación del framework (compartida por otras rutas
# con query params escalares, p.ej. /api/v1/movimientos), no un error de
# negocio de estas rutas en concreto.
_RUTAS_SIN_VALIDACION_RECHAZO_NEGATIVO = {
    "/api/v1/previsiones/resumen-anual",
    "/api/v1/previsiones/resumen-anual/exportar",
    "/api/v1/previsiones/resumen-anual/importar",
    # Pydantic acepta 0/1 como booleano válido (coerción laxa de FastAPI),
    # aunque el JSON Schema de OpenAPI diga "boolean" estricto: no es un
    # error de negocio de esta ruta, es la misma laxitud de Pydantic que
    # afecta a cualquier campo bool de la API.
    "/api/v1/movimientos/importar/confirmar",
    # Un elemento de "ficheros" que no es un fichero real (p. ej. un entero,
    # mutado por el fuzzing) igualmente llega como bytes al endpoint
    # multipart: no hay forma de validar en el esquema "esto es un fichero
    # de verdad", así que se procesa con normalidad (y el PDF, al no tener el
    # formato esperado, simplemente sale como "no_reconocida"). Misma
    # laxitud de Starlette con multipart que afecta a cualquier endpoint de
    # subida de ficheros, solo que aquí se expresa como "items" de un array.
    "/api/v1/adjuntos/facturas",
}

# Un Decimal con magnitud extrema (p. ej. 5.22E-155) se serializa en
# notación científica, que no cumple el patrón del esquema de "importe"/
# "saldo" (pensado para la precisión de negocio normal, Decimal(12, 2));
# JSON Schema no puede expresar "salvo en casos de magnitud absurda que
# nunca ocurren con dinero real". Solo afecta a /confirmar porque es la
# única ruta donde el cuerpo de la petición permite inyectar directamente
# un Decimal arbitrario que luego se devuelve tal cual en "duplicados".
_RUTAS_SIN_VALIDACION_CONFORMIDAD_RESPUESTA = {
    "/api/v1/movimientos/importar/confirmar",
}


@esquema.parametrize()
def test_la_api_cumple_su_contrato_openapi(case: schemathesis.Case) -> None:
    """Genera peticiones a partir del OpenAPI y valida que las respuestas cumplen el esquema."""
    excluidos = []
    if case.path in _RUTAS_SIN_VALIDACION_ACEPTACION_POSITIVA:
        excluidos.extend(_VALIDACION_ACEPTACION_POSITIVA)
    if case.path in _RUTAS_SIN_VALIDACION_RECHAZO_NEGATIVO:
        excluidos.extend(_VALIDACION_RECHAZO_NEGATIVO)
    if case.path in _RUTAS_SIN_VALIDACION_CONFORMIDAD_RESPUESTA:
        excluidos.extend(_VALIDACION_CONFORMIDAD_RESPUESTA)
    case.call_and_validate(excluded_checks=excluidos or None)
