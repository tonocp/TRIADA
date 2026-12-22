import { mount } from '@vue/test-utils';
import Checkbox from 'primevue/checkbox';
import { describe, expect, it } from 'vitest';
import CheckboxField from './CheckboxField.vue';

describe('CheckboxField', () => {
  it('labels the checkbox and reports when it is ticked', () => {
    const wrapper = mount(CheckboxField, {
      props: { id: 'only-payment', label: 'Solo este pago', modelValue: false },
      global: { stubs: { Checkbox: true } },
    });
    const checkbox = wrapper.findComponent(Checkbox);

    expect(checkbox.props('inputId')).toBe('only-payment');
    expect(wrapper.text()).toContain('Solo este pago');
    checkbox.vm.$emit('update:modelValue', true);
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]]);
  });
});
