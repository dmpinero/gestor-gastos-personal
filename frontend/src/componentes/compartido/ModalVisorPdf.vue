<script setup lang="ts">
import { ref, watch } from 'vue'
import { clienteApi } from '@/api/cliente'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/componentes/ui/dialog'

const abierto = ref(false)
const cargando = ref(false)
const error = ref('')
const urlObjeto = ref('')
const tituloActual = ref('')

function limpiarUrlObjeto(): void {
  if (urlObjeto.value) {
    URL.revokeObjectURL(urlObjeto.value)
    urlObjeto.value = ''
  }
}

// Se descarga el PDF como Blob y se muestra desde una URL de objeto en vez
// de apuntar el iframe directamente a la API: el backend envía
// `frame-ancestors 'none'` por seguridad, lo que impide embeber su
// respuesta en un iframe aunque sea mismo origen; una blob: URL no lleva
// cabeceras de servidor, así que esa política no aplica.
async function abrir(ruta: string, titulo: string): Promise<void> {
  tituloActual.value = titulo
  error.value = ''
  cargando.value = true
  abierto.value = true
  try {
    const blob = await clienteApi.descargar(ruta)
    limpiarUrlObjeto()
    urlObjeto.value = URL.createObjectURL(blob)
  } catch {
    error.value = 'No se ha podido cargar el fichero.'
  } finally {
    cargando.value = false
  }
}

watch(abierto, (valor) => {
  if (!valor) limpiarUrlObjeto()
})

defineExpose({ abrir })
</script>

<template>
  <Dialog v-model:open="abierto">
    <DialogContent class="flex h-[90vh] w-[90vw] max-w-none flex-col">
      <DialogHeader class="shrink-0">
        <DialogTitle class="truncate pr-6">{{ tituloActual }}</DialogTitle>
      </DialogHeader>
      <p v-if="cargando" class="text-muted-foreground text-sm">Cargando…</p>
      <p v-else-if="error" class="text-destructive text-sm" role="alert">{{ error }}</p>
      <iframe
        v-else-if="urlObjeto"
        :src="urlObjeto"
        :title="tituloActual"
        class="min-h-0 w-full flex-1 rounded border"
      />
    </DialogContent>
  </Dialog>
</template>
