import MonthField from '@/shared/components/molecules/MonthField.vue';
import { i18n } from '@/shared/i18n';
import { mount } from '@vue/test-utils';
import Checkbox from 'primevue/checkbox';
import { describe, expect, it } from 'vitest';
import RecurringScopeFields from './RecurringScopeFields.vue';

const period = { year: 2026, month: 3 };

function mountFields(onlyMonth: boolean) {
  return mount(RecurringScopeFields, {
    props: { id: 'scope', modelValue: { period, onlyMonth } },
    global: { plugins: [i18n], stubs: { MonthField: true, Checkbox: true } },
  });
}

describe('RecurringScopeFields', () => {
  it('describes whether the change reaches the following months', () => {
    const { t } = i18n.global;

    expect(mountFields(false).findComponent(MonthField).props()).toMatchObject({
      label: t('transaction.effectiveDate'),
      hint: t('transaction.fromMonthHint'),
    });
    expect(mountFields(true).findComponent(MonthField).props()).toMatchObject({
      label: t('transaction.month'),
      hint: t('transaction.onlyMonthHint'),
    });
  });

  it('does not limit the change to the current year', () => {
    const { hint } = mountFields(false).findComponent(MonthField).props();

    expect(hint).toBe('Se aplica al mes completo y a los siguientes.');
  });

  it('changes the month without losing the single-month choice', () => {
    const wrapper = mountFields(true);
    const next = { year: 2026, month: 4 };

    wrapper.findComponent(MonthField).vm.$emit('update:modelValue', next);

    expect(wrapper.emitted('update:modelValue')).toEqual([[{ period: next, onlyMonth: true }]]);
  });

  it('toggles the single-month choice without losing the month', () => {
    const wrapper = mountFields(false);

    wrapper.findComponent(Checkbox).vm.$emit('update:modelValue', true);

    expect(wrapper.emitted('update:modelValue')).toEqual([[{ period, onlyMonth: true }]]);
  });
});
