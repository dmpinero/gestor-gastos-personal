<script setup lang="ts">
import { MessageSquareText } from '@lucide/vue'
import { Popover, PopoverContent, PopoverTrigger } from '@/componentes/ui/popover'

defineProps<{ comentario: string | null }>()
</script>

<template>
  <Popover v-if="comentario">
    <PopoverTrigger as-child>
      <button
        type="button"
        class="text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center"
        aria-label="Ver comentario"
        title="Ver comentario"
        @click.stop
      >
        <MessageSquareText class="size-4" />
      </button>
    </PopoverTrigger>
    <PopoverContent class="w-64 p-2 text-sm whitespace-pre-line" @click.stop>
      {{ comentario }}
    </PopoverContent>
  </Popover>
</template>
