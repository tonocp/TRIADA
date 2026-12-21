import type { PeriodicExpense } from '@/domain/entities';
import { i18n } from '@/shared/i18n';
import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import Dialog from 'primevue/dialog';
import { describe, expect, it } from 'vitest';
import PeriodicExpensesDialog from './PeriodicExpensesDialog.vue';

const series = (id: string, description: string): PeriodicExpense => ({
  id,
  group: 'needs',
  categoryId: 'housing',
  amount: 60_000,
  description,
  intervalMonths: 12,
  nextDate: '2027-03-10',
});

function mountDialog(expenses: PeriodicExpense[]) {
  return mount(PeriodicExpensesDialog, {
    props: {
      visible: true,
      expenses,
      categoryLabel: () => 'Vivienda',
    },
    global: {
      plugins: [i18n, PrimeVue],
      stubs: { Dialog: { template: '<div><slot /></div>' } },
    },
  });
}

describe('PeriodicExpensesDialog', () => {
  it('shows how often each expense repeats and when it is next due', () => {
    const rows = mountDialog([series('1', 'Seguro'), series('2', '')]).findAll('li');

    expect(rows.map((row) => row.get('strong').text())).toEqual(['Seguro', 'Vivienda']);
    expect(rows[0]!.text()).toContain('600');
    expect(rows[0]!.text()).toContain('Cada año');
    expect(rows[0]!.text()).toContain('10 mar 2027');
  });

  it('reports which series to edit or end', async () => {
    const second = series('2', 'IBI');
    const wrapper = mountDialog([series('1', 'Seguro'), second]);

    await wrapper.findAll('[data-testid="edit-periodic-expense"]')[1]!.trigger('click');
    await wrapper.findAll('[data-testid="end-periodic-expense"]')[1]!.trigger('click');

    expect(wrapper.emitted('edit')).toEqual([[second]]);
    expect(wrapper.emitted('end')).toEqual([[second]]);
  });

  it('closes when the dialog is dismissed', () => {
    const wrapper = mountDialog([]);

    wrapper.findComponent(Dialog).vm.$emit('update:visible', false);

    expect(wrapper.emitted('update:visible')).toEqual([[false]]);
  });
});
