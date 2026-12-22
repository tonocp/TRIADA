import CheckboxField from '@/shared/components/molecules/CheckboxField.vue';
import { i18n } from '@/shared/i18n';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import PaymentScopeField from './PaymentScopeField.vue';

function mountField(action: 'edit' | 'delete', modelValue: boolean) {
  return mount(PaymentScopeField, {
    props: { id: 'scope', action, date: '10 mar 2027', modelValue },
    global: { plugins: [i18n], stubs: { Checkbox: true } },
  });
}

describe('PaymentScopeField', () => {
  it('offers to extend the change to the following payments', () => {
    const wrapper = mountField('edit', false);
    const field = wrapper.findComponent(CheckboxField);

    expect(field.props('label')).toBe('Aplicar también a los pagos siguientes');
    field.vm.$emit('update:modelValue', true);
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]]);
  });

  it('explains which payments an edit or a deletion reaches', () => {
    const hint = (action: 'edit' | 'delete', following: boolean) =>
      mountField(action, following).get('.transaction-hint').text();

    expect(hint('edit', false)).toBe('Solo se cambia el pago del 10 mar 2027.');
    expect(hint('edit', true)).toBe(
      'Se cambian el pago del 10 mar 2027 y los siguientes. Los anteriores se conservan.',
    );
    expect(hint('delete', false)).toBe('Solo se eliminará el pago del 10 mar 2027.');
    expect(hint('delete', true)).toBe(
      'Se eliminarán el pago del 10 mar 2027 y los siguientes. Los anteriores se conservan.',
    );
  });
});
