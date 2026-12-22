import { i18n } from '@/shared/i18n';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import RepeatField from './RepeatField.vue';

function mountField(modelValue: number) {
  const wrapper = mount(RepeatField, {
    props: {
      id: 'repeat',
      modelValue,
      'onUpdate:modelValue': (value: number) => wrapper.setProps({ modelValue: value }),
    },
    global: { plugins: [i18n] },
  });
  return wrapper;
}

const description = (wrapper: ReturnType<typeof mountField>) =>
  wrapper.get('#repeat-description').text();

describe('RepeatField', () => {
  it('says it does not repeat at zero and cannot go below it', () => {
    const wrapper = mountField(0);

    expect(wrapper.get('input').element.value).toBe('0');
    expect(description(wrapper)).toBe('No se repite');
    expect(wrapper.get('[data-testid="repeat-less"]').attributes('disabled')).toBeDefined();
  });

  it('counts months up and down and spells them out', async () => {
    const wrapper = mountField(11);

    await wrapper.get('[data-testid="repeat-more"]').trigger('click');
    expect(wrapper.props('modelValue')).toBe(12);
    expect(description(wrapper)).toBe('1 año');
    await wrapper.get('[data-testid="repeat-more"]').trigger('click');
    expect(description(wrapper)).toBe('1 año y 1 mes');
    await wrapper.get('[data-testid="repeat-less"]').trigger('click');
    await wrapper.get('[data-testid="repeat-less"]').trigger('click');
    expect(wrapper.props('modelValue')).toBe(11);
    expect(description(wrapper)).toBe('11 meses');
  });

  it('keeps only the digits typed and reads an empty field as zero', async () => {
    const wrapper = mountField(0);
    const input = wrapper.get('input');

    await input.setValue('2.5a');
    expect(wrapper.props('modelValue')).toBe(25);
    expect(input.element.value).toBe('25');
    expect(description(wrapper)).toBe('2 años y 1 mes');
    await input.setValue('');
    expect(wrapper.props('modelValue')).toBe(0);
    expect(input.element.value).toBe('0');
  });

  it('replaces the zero with what is typed wherever the caret was', async () => {
    const wrapper = mountField(0);
    const input = wrapper.get('input');

    input.element.value = '60';
    input.element.dispatchEvent(new InputEvent('input', { data: '6' }));
    await nextTick();
    expect(wrapper.props('modelValue')).toBe(6);
    expect(input.element.value).toBe('6');

    input.element.value = '60';
    input.element.dispatchEvent(new InputEvent('input', { data: '0' }));
    await nextTick();
    expect(wrapper.props('modelValue')).toBe(60);
  });

  it('labels the buttons and ties the description to the field', () => {
    const wrapper = mountField(3);

    expect(wrapper.get('[data-testid="repeat-less"]').attributes('aria-label')).toBe(
      'Un mes menos',
    );
    expect(wrapper.get('[data-testid="repeat-more"]').attributes('aria-label')).toBe('Un mes más');
    expect(wrapper.get('input').attributes()).toMatchObject({
      id: 'repeat',
      inputmode: 'numeric',
      'aria-describedby': 'repeat-description',
    });
    expect(wrapper.get('label').attributes('for')).toBe('repeat');
  });
});
