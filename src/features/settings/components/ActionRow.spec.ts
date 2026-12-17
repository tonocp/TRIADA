import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import ActionRow from './ActionRow.vue';

const props = { icon: 'pi-download', label: 'Guardar una copia', hint: 'Con todos tus datos' };

describe('ActionRow', () => {
  it('is a single button that names the action and its consequence', async () => {
    const onClick = vi.fn();
    const wrapper = mount(ActionRow, { props, attrs: { id: 'save', onClick } });

    const button = wrapper.get('button#save');
    expect(button.get('strong').text()).toBe(props.label);
    expect(button.text()).toContain(props.hint);
    expect(button.classes()).not.toContain('action-row--danger');
    await button.trigger('click');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('marks destructive actions', () => {
    const wrapper = mount(ActionRow, { props: { ...props, danger: true } });

    expect(wrapper.classes()).toContain('action-row--danger');
  });
});
