import { i18n } from '@/shared/i18n';
import { mount } from '@vue/test-utils';
import DatePicker from 'primevue/datepicker';
import { describe, expect, it } from 'vitest';
import MonthField from './MonthField.vue';

function mountField() {
  return mount(MonthField, {
    props: {
      id: 'from-month',
      label: 'Desde',
      hint: 'Mes completo',
      modelValue: { year: 2026, month: 12 },
    },
    global: { plugins: [i18n], stubs: { DatePicker: true } },
  });
}

describe('MonthField', () => {
  it('offers months instead of days and explains the scope', () => {
    const wrapper = mountField();
    const picker = wrapper.findComponent(DatePicker);

    expect(picker.props('view')).toBe('month');
    expect(picker.props('manualInput')).toBe(false);
    expect(picker.props('modelValue')).toEqual(new Date(2026, 11, 1));
    expect(picker.props('inputId')).toBe('from-month');
    expect(wrapper.get('label').attributes('for')).toBe('from-month');
    expect(wrapper.text()).toContain('Mes completo');
  });

  it('emits the chosen period and ignores an empty selection', () => {
    const wrapper = mountField();
    const picker = wrapper.findComponent(DatePicker);

    picker.vm.$emit('update:modelValue', null);
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();

    picker.vm.$emit('update:modelValue', new Date(2027, 0, 1));
    expect(wrapper.emitted('update:modelValue')).toEqual([[{ year: 2027, month: 1 }]]);
  });
});
