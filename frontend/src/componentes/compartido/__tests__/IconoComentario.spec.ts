import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import IconoComentario from '../IconoComentario.vue'

describe('IconoComentario', () => {
  it('no muestra nada cuando el movimiento no tiene comentario', () => {
    const wrapper = mount(IconoComentario, { props: { comentario: null } })

    expect(wrapper.find('button[aria-label="Ver comentario"]').exists()).toBe(false)
  })

  it('muestra el icono cuando el movimiento tiene comentario', () => {
    const wrapper = mount(IconoComentario, { props: { comentario: 'Pagado en 3 plazos' } })

    expect(wrapper.find('button[aria-label="Ver comentario"]').exists()).toBe(true)
  })

  it('al pulsar el icono, se ve el comentario completo', async () => {
    const wrapper = mount(IconoComentario, {
      props: { comentario: 'Gasto comunidad propietarios' },
      attachTo: document.body,
    })

    await wrapper.get('button[aria-label="Ver comentario"]').trigger('click')

    expect(document.body.textContent).toContain('Gasto comunidad propietarios')
  })
})
