import CheckboxField from '@/shared/components/molecules/CheckboxField.vue';
import { i18n } from '@/shared/i18n';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import PeriodicScopeField from './PeriodicScopeField.vue';

describe('PeriodicScopeField', () => {
  it('names the payment and reports whether only that one changes', () => {
    const wrapper = mount(PeriodicScopeField, {
      props: { id: 'scope', date: '10 mar 2027', modelValue: false },
      global: { plugins: [i18n], stubs: { Checkbox: true } },
    });
    const field = wrapper.findComponent(CheckboxField);

    expect(field.props('label')).toContain('10 mar 2027');
    expect(wrapper.text()).toContain(i18n.global.t('transaction.periodicScopeHint'));
    field.vm.$emit('update:modelValue', true);
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]]);
  });
});
