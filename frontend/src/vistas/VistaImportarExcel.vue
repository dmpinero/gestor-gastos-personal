<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { DriveStep } from 'driver.js'

import { clienteApi, ErrorApi } from '@/api/cliente'
import type {
  AnalisisImportacionExcel,
  ResultadoFactura,
  ResumenImportacion,
  ResumenImportacionConceptosPrevistos,
} from '@/api/tipos'
import DialogoDetalleError from '@/componentes/compartido/DialogoDetalleError.vue'
import ModalProgresoBloqueante from '@/componentes/compartido/ModalProgresoBloqueante.vue'
import ModalVisorPdf from '@/componentes/compartido/ModalVisorPdf.vue'
import { useRegistrarTourPagina } from '@/composables/useTourGuiado'
import { Button } from '@/componentes/ui/button'
import ModalComparacionDuplicados from '@/componentes/importacion/ModalComparacionDuplicados.vue'
import ModalRevisionImportacionExcel from '@/componentes/importacion/ModalRevisionImportacionExcel.vue'
import ZonaSoltarFichero from '@/componentes/importacion/ZonaSoltarFichero.vue'
import { useTiendaCategorias } from '@/stores/categorias'
import { useTiendaPrevisiones } from '@/stores/previsiones'

const router = useRouter()
const tiendaPrevisiones = useTiendaPrevisiones()
const tiendaCategorias = useTiendaCategorias()
const modalRevision = ref<InstanceType<typeof ModalRevisionImportacionExcel> | null>(null)
const visorFacturas = ref<InstanceType<typeof ModalVisorPdf>>()

onMounted(() => {
  // Necesaria para resolver categoria_id/subcategoria_id a nombres en la
  // modal de comparación de duplicados.
  tiendaCategorias.cargar()
})

interface ResultadoImportacionFichero {
  nombreFichero: string
  resumen?: ResumenImportacion
  error?: string
  traza?: string
}

const ficherosSeleccionados = ref<File[]>([])
const importando = ref(false)
const resultados = ref<ResultadoImportacionFichero[]>([])
const ficheroEnProceso = ref<string | null>(null)
const progreso = ref<{ procesadas: number; total: number } | null>(null)

const resumenAgregado = computed(() => {
  const conExito = resultados.value.filter(
    (resultado): resultado is ResultadoImportacionFichero & { resumen: ResumenImportacion } =>
      resultado.resumen !== undefined,
  )
  if (conExito.length === 0) return null

  return {
    movimientos_importados: conExito.reduce(
      (total, r) => total + r.resumen.movimientos_importados,
      0,
    ),
    movimientos_omitidos_por_duplicado: conExito.reduce(
      (total, r) => total + r.resumen.movimientos_omitidos_por_duplicado,
      0,
    ),
    categorias_creadas: [...new Set(conExito.flatMap((r) => r.resumen.categorias_creadas))],
    subcategorias_creadas: [...new Set(conExito.flatMap((r) => r.resumen.subcategorias_creadas))],
    tickets_mercadona_asociados: conExito.reduce(
      (total, r) => total + r.resumen.tickets_mercadona_asociados,
      0,
    ),
  }
})

const duplicadosAgregados = computed(() =>
  resultados.value.flatMap((resultado) => resultado.resumen?.duplicados ?? []),
)

const ficherosConError = computed(() => resultados.value.filter((r) => r.error !== undefined))

// Se navega a la cuenta del primer fichero importado con éxito; para el caso
// habitual (un solo fichero, o varios de la misma cuenta) es la cuenta
// correcta en todos los casos.
const cuentaIdImportada = computed(
  () => resultados.value.find((r) => r.resumen !== undefined)?.resumen?.cuenta_id,
)

function verMovimientosImportados(): void {
  if (cuentaIdImportada.value === undefined) return
  router.push({
    path: '/movimientos',
    query: { cuenta_id: String(cuentaIdImportada.value) },
  })
}

function onFicherosElegidos(ficheros: File[]): void {
  ficherosSeleccionados.value = ficheros
  resultados.value = []
}

function esExcel(nombreFichero: string): boolean {
  const nombre = nombreFichero.toLowerCase()
  return nombre.endsWith('.xlsx') || nombre.endsWith('.xls')
}

async function importarExcelConRevision(fichero: File): Promise<ResumenImportacion | null> {
  const analisis = await clienteApi.subirArchivo<AnalisisImportacionExcel>(
    '/movimientos/importar/analizar',
    'fichero',
    fichero,
  )
  // Se oculta el modal de "preparando" mientras el usuario revisa/edita la
  // propuesta; no hay progreso que mostrar en esa espera (depende del
  // usuario, no del servidor).
  ficheroEnProceso.value = null
  const analisisConfirmado = await modalRevision.value?.abrir(analisis, fichero.name)
  if (!analisisConfirmado) return null // el usuario canceló: no se importa este fichero
  ficheroEnProceso.value = fichero.name
  return await clienteApi.crear<ResumenImportacion>(
    '/movimientos/importar/confirmar',
    analisisConfirmado,
  )
}

async function importar(): Promise<void> {
  if (ficherosSeleccionados.value.length === 0) return

  importando.value = true
  resultados.value = []
  // Se procesan uno a uno: si un fichero falla (p. ej. extensión no
  // soportada), no debe impedir que se importen el resto ("procesamiento
  // masivo" resiliente a fallos parciales).
  for (const fichero of ficherosSeleccionados.value) {
    ficheroEnProceso.value = fichero.name
    progreso.value = null
    try {
      const resumen = esExcel(fichero.name)
        ? await importarExcelConRevision(fichero)
        : await clienteApi.subirArchivoConProgreso<ResumenImportacion>(
            '/movimientos/importar',
            'fichero',
            fichero,
            (procesadas, total) => {
              progreso.value = { procesadas, total }
            },
          )
      if (resumen) resultados.value.push({ nombreFichero: fichero.name, resumen })
    } catch (motivo) {
      resultados.value.push({
        nombreFichero: fichero.name,
        error: (motivo as Error).message,
        traza: motivo instanceof ErrorApi ? motivo.traza : undefined,
      })
    }
  }
  ficheroEnProceso.value = null
  progreso.value = null
  // La importación puede haber creado categorías/subcategorías nuevas: se
  // recarga la tienda para que la modal de comparación de duplicados pueda
  // resolver sus nombres (si no, un duplicado cuya categoría se creó en esta
  // misma importación se quedaría sin nombre por no estar aún en caché).
  await tiendaCategorias.cargar()
  importando.value = false
}

interface ResultadoImportacionConceptosFichero {
  nombreFichero: string
  resumen?: ResumenImportacionConceptosPrevistos
  error?: string
  traza?: string
}

const ficherosSeleccionadosConceptos = ref<File[]>([])
const importandoConceptos = ref(false)
const resultadosConceptos = ref<ResultadoImportacionConceptosFichero[]>([])

const resumenAgregadoConceptos = computed(() => {
  const conExito = resultadosConceptos.value.filter(
    (
      resultado,
    ): resultado is ResultadoImportacionConceptosFichero & {
      resumen: ResumenImportacionConceptosPrevistos
    } => resultado.resumen !== undefined,
  )
  if (conExito.length === 0) return null

  return {
    conceptos_creados: conExito.reduce((total, r) => total + r.resumen.conceptos_creados, 0),
    conceptos_omitidos_por_duplicado: conExito.reduce(
      (total, r) => total + r.resumen.conceptos_omitidos_por_duplicado,
      0,
    ),
    categorias_creadas: [...new Set(conExito.flatMap((r) => r.resumen.categorias_creadas))],
    subcategorias_creadas: [...new Set(conExito.flatMap((r) => r.resumen.subcategorias_creadas))],
  }
})

const ficherosConErrorConceptos = computed(() =>
  resultadosConceptos.value.filter((r) => r.error !== undefined),
)

function onFicherosElegidosConceptos(ficheros: File[]): void {
  ficherosSeleccionadosConceptos.value = ficheros
  resultadosConceptos.value = []
}

async function importarConceptos(): Promise<void> {
  if (ficherosSeleccionadosConceptos.value.length === 0) return

  importandoConceptos.value = true
  resultadosConceptos.value = []
  for (const fichero of ficherosSeleccionadosConceptos.value) {
    const resumen = await tiendaPrevisiones.importarConceptosPrevistosExcel(fichero)
    if (resumen) {
      resultadosConceptos.value.push({ nombreFichero: fichero.name, resumen })
    } else {
      resultadosConceptos.value.push({
        nombreFichero: fichero.name,
        error: tiendaPrevisiones.error ?? 'Error desconocido',
        traza: tiendaPrevisiones.errorTraza ?? undefined,
      })
    }
  }
  importandoConceptos.value = false
}

function verResumenAnual(): void {
  router.push('/resumen-anual')
}

const ficherosSeleccionadosFacturas = ref<File[]>([])
const adjuntandoFacturas = ref(false)
const resultadosFacturas = ref<ResultadoFactura[]>([])
const errorFacturas = ref<string | null>(null)

function onFicherosElegidosFacturas(ficheros: File[]): void {
  ficherosSeleccionadosFacturas.value = ficheros
  resultadosFacturas.value = []
  errorFacturas.value = null
}

const ETIQUETAS_ESTADO_FACTURA: Record<ResultadoFactura['estado'], string> = {
  asociada: 'asociada al movimiento',
  sin_movimiento: 'sin movimiento con esa fecha e importe',
  ambigua: 'varias coincidencias: revísalo a mano',
  no_reconocida: 'PDF no reconocido como factura soportada',
}

function etiquetaResultadoFactura(resultado: ResultadoFactura): string {
  const base = ETIQUETAS_ESTADO_FACTURA[resultado.estado]
  return resultado.movimiento_id !== null ? `${base} Nº ${resultado.movimiento_id}` : base
}

function verFactura(resultado: ResultadoFactura): void {
  if (resultado.adjunto_id === null) return
  visorFacturas.value?.abrir(`/adjuntos/${resultado.adjunto_id}/ver`, resultado.nombre_fichero)
}

async function adjuntarFacturas(): Promise<void> {
  if (ficherosSeleccionadosFacturas.value.length === 0) return

  adjuntandoFacturas.value = true
  resultadosFacturas.value = []
  errorFacturas.value = null
  try {
    resultadosFacturas.value = await clienteApi.subirArchivos<ResultadoFactura[]>(
      '/adjuntos/facturas',
      'ficheros',
      ficherosSeleccionadosFacturas.value,
    )
  } catch (motivo) {
    errorFacturas.value = (motivo as Error).message
  } finally {
    adjuntandoFacturas.value = false
  }
}

function pasosTour(): DriveStep[] {
  return [
    {
      element: '[data-tour="importar-movimientos"]',
      popover: {
        title: 'Importar movimientos',
        description:
          'Sube uno o varios extractos bancarios en Excel o PDF. Tras importarlos con éxito, aquí mismo aparece un resumen con lo importado y lo omitido por duplicado.',
      },
    },
    {
      element: '[data-tour="importar-conceptos"]',
      popover: {
        title: 'Importar conceptos previstos',
        description:
          'Sube uno o varios Excel con las categorías, periodicidad e importe previsto de tu presupuesto anual, para darlos de alta en el Resumen anual de una vez.',
      },
    },
    {
      element: '[data-tour="adjuntar-facturas"]',
      popover: {
        title: 'Adjuntar facturas',
        description:
          'Sube una o varias facturas en PDF (descargadas a mano de la web del proveedor, p. ej. Vodafone) y se adjuntan solas al movimiento cuya fecha e importe coincidan exactamente.',
      },
    },
  ]
}

useRegistrarTourPagina({ pasos: pasosTour })
</script>

<template>
  <section>
    <ModalRevisionImportacionExcel ref="modalRevision" />
    <div data-tour="importar-movimientos">
      <h2 class="text-xl font-semibold">Importar movimientos</h2>
      <p class="text-muted-foreground mt-2">
        Sube uno o varios extractos de tu banco en formato .xls, .xlsx o .pdf.
      </p>

      <form class="mt-4 flex flex-col items-start gap-3" @submit.prevent="importar">
        <ZonaSoltarFichero
          :ficheros-seleccionados="ficherosSeleccionados"
          etiqueta="archivos Excel o PDF"
          accept=".xls,.xlsx,.pdf"
          class="w-full"
          @ficheros-elegidos="onFicherosElegidos"
        />
        <Button
          type="submit"
          variant="success"
          :disabled="ficherosSeleccionados.length === 0 || importando"
        >
          {{ importando ? 'Importando…' : 'Importar' }}
        </Button>
      </form>

      <ModalProgresoBloqueante
        v-if="importando && ficheroEnProceso"
        :titulo="`Importando ${ficheroEnProceso}`"
        etiqueta-unidad="filas"
        :progreso="progreso"
      />

      <div v-if="ficherosConError.length > 0" class="mt-4 text-sm text-destructive" role="alert">
        <p v-for="resultado in ficherosConError" :key="resultado.nombreFichero">
          {{ resultado.nombreFichero }}: {{ resultado.error }}
          <DialogoDetalleError :mensaje="resultado.error ?? ''" :traza="resultado.traza" />
        </p>
      </div>

      <div
        v-if="resumenAgregado"
        class="mt-6 rounded-lg border p-4"
        data-test="resumen-importacion"
      >
        <h3 class="font-medium">Resumen de la importación</h3>
        <ul class="mt-2 text-sm">
          <li>Movimientos importados: {{ resumenAgregado.movimientos_importados }}</li>
          <li class="flex items-center gap-2">
            Movimientos omitidos por duplicado:
            {{ resumenAgregado.movimientos_omitidos_por_duplicado }}
            <ModalComparacionDuplicados
              v-if="duplicadosAgregados.length > 0"
              :nombre-fichero="
                resultados.length === 1
                  ? (resultados[0]?.nombreFichero ?? '')
                  : 'Todos los ficheros'
              "
              :duplicados="duplicadosAgregados"
            />
          </li>
          <li>
            Categorías nuevas: {{ resumenAgregado.categorias_creadas.join(', ') || 'ninguna' }}
          </li>
          <li>
            Subcategorías nuevas:
            {{ resumenAgregado.subcategorias_creadas.join(', ') || 'ninguna' }}
          </li>
          <li v-if="resumenAgregado.tickets_mercadona_asociados > 0">
            Tickets de Mercadona asociados automáticamente desde Gmail:
            {{ resumenAgregado.tickets_mercadona_asociados }}
          </li>
        </ul>

        <ul v-if="resultados.length > 1" class="mt-4 space-y-1 border-t pt-2 text-sm">
          <li v-for="resultado in resultados" :key="resultado.nombreFichero">
            <template v-if="resultado.resumen">
              {{ resultado.nombreFichero }}:
              {{ resultado.resumen.movimientos_importados }} importados,
              {{ resultado.resumen.movimientos_omitidos_por_duplicado }} omitidos
            </template>
            <template v-else>{{ resultado.nombreFichero }}: {{ resultado.error }}</template>
          </li>
        </ul>

        <Button variant="outline" class="mt-4" @click="verMovimientosImportados">
          Ver movimientos importados
        </Button>
      </div>
    </div>

    <section class="mt-10 border-t pt-8" data-tour="importar-conceptos">
      <h2 class="text-xl font-semibold">Importar conceptos previstos</h2>
      <p class="text-muted-foreground mt-2">
        Sube uno o varios Excel con columnas Categoría, Subcategoría, Periodicidad e Importe
        previsto para dar de alta conceptos previstos del Resumen anual.
      </p>

      <form class="mt-4 flex flex-col items-start gap-3" @submit.prevent="importarConceptos">
        <ZonaSoltarFichero
          :ficheros-seleccionados="ficherosSeleccionadosConceptos"
          etiqueta="archivos Excel de conceptos previstos"
          accept=".xlsx"
          class="w-full"
          @ficheros-elegidos="onFicherosElegidosConceptos"
        />
        <Button
          type="submit"
          variant="success"
          :disabled="ficherosSeleccionadosConceptos.length === 0 || importandoConceptos"
        >
          {{ importandoConceptos ? 'Importando…' : 'Importar' }}
        </Button>
      </form>

      <div
        v-if="ficherosConErrorConceptos.length > 0"
        class="mt-4 text-sm text-destructive"
        role="alert"
      >
        <p v-for="resultado in ficherosConErrorConceptos" :key="resultado.nombreFichero">
          {{ resultado.nombreFichero }}: {{ resultado.error }}
          <DialogoDetalleError :mensaje="resultado.error ?? ''" :traza="resultado.traza" />
        </p>
      </div>

      <div
        v-if="resumenAgregadoConceptos"
        class="mt-6 rounded-lg border p-4"
        data-test="resumen-importacion-conceptos-previstos"
      >
        <h3 class="font-medium">Resumen de la importación</h3>
        <ul class="mt-2 text-sm">
          <li>Conceptos creados: {{ resumenAgregadoConceptos.conceptos_creados }}</li>
          <li>
            Conceptos omitidos por duplicado:
            {{ resumenAgregadoConceptos.conceptos_omitidos_por_duplicado }}
          </li>
          <li>
            Categorías nuevas:
            {{ resumenAgregadoConceptos.categorias_creadas.join(', ') || 'ninguna' }}
          </li>
          <li>
            Subcategorías nuevas:
            {{ resumenAgregadoConceptos.subcategorias_creadas.join(', ') || 'ninguna' }}
          </li>
        </ul>

        <ul v-if="resultadosConceptos.length > 1" class="mt-4 space-y-1 border-t pt-2 text-sm">
          <li v-for="resultado in resultadosConceptos" :key="resultado.nombreFichero">
            <template v-if="resultado.resumen">
              {{ resultado.nombreFichero }}: {{ resultado.resumen.conceptos_creados }} creados,
              {{ resultado.resumen.conceptos_omitidos_por_duplicado }} omitidos
            </template>
            <template v-else>{{ resultado.nombreFichero }}: {{ resultado.error }}</template>
          </li>
        </ul>

        <Button variant="outline" class="mt-4" @click="verResumenAnual">
          Ver en Resumen anual
        </Button>
      </div>
    </section>

    <section class="mt-10 border-t pt-8" data-tour="adjuntar-facturas">
      <h2 class="text-xl font-semibold">Adjuntar facturas</h2>
      <p class="text-muted-foreground mt-2">
        Sube una o varias facturas en PDF descargadas a mano de la web del proveedor (p. ej.
        Vodafone): se adjuntan solas al movimiento cuya fecha e importe coincidan exactamente.
      </p>

      <form class="mt-4 flex flex-col items-start gap-3" @submit.prevent="adjuntarFacturas">
        <ZonaSoltarFichero
          :ficheros-seleccionados="ficherosSeleccionadosFacturas"
          etiqueta="facturas en PDF"
          accept=".pdf"
          class="w-full"
          @ficheros-elegidos="onFicherosElegidosFacturas"
        />
        <Button
          type="submit"
          variant="success"
          :disabled="ficherosSeleccionadosFacturas.length === 0 || adjuntandoFacturas"
        >
          {{ adjuntandoFacturas ? 'Adjuntando…' : 'Adjuntar' }}
        </Button>
      </form>

      <p v-if="errorFacturas" class="mt-4 text-sm text-destructive" role="alert">
        {{ errorFacturas }}
      </p>

      <ul
        v-if="resultadosFacturas.length > 0"
        class="mt-6 space-y-1 rounded-lg border p-4 text-sm"
        data-test="resultado-adjuntar-facturas"
      >
        <li v-for="resultado in resultadosFacturas" :key="resultado.nombre_fichero">
          <template v-if="resultado.estado === 'asociada'">
            {{ resultado.nombre_fichero }}:
            <button
              type="button"
              class="underline-offset-2 hover:underline"
              @click="verFactura(resultado)"
            >
              {{ etiquetaResultadoFactura(resultado) }}
            </button>
          </template>
          <template v-else>
            {{ resultado.nombre_fichero }}: {{ etiquetaResultadoFactura(resultado) }}
          </template>
        </li>
      </ul>
    </section>

    <ModalVisorPdf ref="visorFacturas" />
  </section>
</template>
