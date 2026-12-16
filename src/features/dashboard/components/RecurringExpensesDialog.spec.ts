import type { Expense } from '@/domain/entities';
import { i18n } from '@/shared/i18n';
import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import Dialog from 'primevue/dialog';
import { describe, expect, it } from 'vitest';
import RecurringExpensesDialog from './RecurringExpensesDialog.vue';

const expense = (id: string, description: string): Expense => ({
  id,
  budgetMonthId: 'month',
  group: 'needs',
  categoryId: 'housing',
  amount: 6_000,
  description,
  recurringRuleId: 'rule',
  createdAt: '',
  updatedAt: '',
});

function mountDialog(expenses: Expense[]) {
  return mount(RecurringExpensesDialog, {
    props: { visible: true, expenses, categoryLabel: () => 'Vivienda' },
    global: {
      plugins: [i18n, PrimeVue],
      stubs: { Dialog: { template: '<div><slot /><slot name="footer" /></div>' } },
    },
  });
}

describe('RecurringExpensesDialog', () => {
  it('names each expense by its description or its category', () => {
    const rows = mountDialog([expense('1', 'Luz'), expense('2', '')]).findAll(
      '[data-testid="recurring-expense"]',
    );

    expect(rows.map((row) => row.get('strong').text())).toEqual(['Luz', 'Vivienda']);
    expect(rows[0]!.text()).toContain('60');
  });

  it('reports which expense to edit or end, and the request to add one', async () => {
    const second = expense('2', 'Agua');
    const wrapper = mountDialog([expense('1', 'Luz'), second]);

    await wrapper.findAll('[data-testid="edit-recurring-expense"]')[1]!.trigger('click');
    await wrapper.findAll('[data-testid="end-recurring-expense"]')[1]!.trigger('click');
    await wrapper.get('#add-recurring-expense').trigger('click');

    expect(wrapper.emitted('edit')).toEqual([[second]]);
    expect(wrapper.emitted('end')).toEqual([[second]]);
    expect(wrapper.emitted('add')).toHaveLength(1);
  });

  it('explains when the month has no recurring expenses', () => {
    const wrapper = mountDialog([]);

    expect(wrapper.text()).toContain(i18n.global.t('transaction.noRecurringExpenses'));
    expect(wrapper.find('ul').exists()).toBe(false);
  });

  it('closes when the dialog is dismissed', () => {
    const wrapper = mountDialog([]);

    wrapper.findComponent(Dialog).vm.$emit('update:visible', false);

    expect(wrapper.emitted('update:visible')).toEqual([[false]]);
  });
});
