import type { RecurringExpense } from '@/domain/entities';
import { i18n } from '@/shared/i18n';
import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it } from 'vitest';
import RecurringExpensesSection from './RecurringExpensesSection.vue';

const series = (id: string, description: string, intervalMonths = 1): RecurringExpense => ({
  id,
  group: 'needs',
  categoryId: 'housing',
  amount: 6_000,
  description,
  intervalMonths,
  nextDate: '2027-03-10',
});

function mountSection(expenses: RecurringExpense[]) {
  return mount(RecurringExpensesSection, {
    props: { expenses, categoryLabel: () => 'Vivienda' },
    global: { plugins: [i18n, PrimeVue] },
  });
}

describe('RecurringExpensesSection', () => {
  it('is a section headed "Gastos recurrentes"', () => {
    const section = mountSection([]).get('section');

    expect(section.get('h2.section-heading').text()).toBe('Gastos recurrentes');
    expect(section.attributes('aria-labelledby')).toBe(section.get('h2').attributes('id'));
  });

  it('lists every series with its name, amount, frequency and next payment', () => {
    const rows = mountSection([series('1', 'Luz'), series('2', '', 12)]).findAll(
      '[data-testid="recurring-expense"]',
    );

    expect(rows.map((row) => row.get('strong').text())).toEqual(['Luz', 'Vivienda']);
    expect(rows[0]!.text()).toContain('60');
    expect(rows[0]!.text()).toContain('Cada mes');
    expect(rows[1]!.text()).toContain('Cada año');
    expect(rows[1]!.text()).toContain('Próximo pago: 10 mar 2027');
  });

  it('reports which series to edit or end, and offers no way to add one', async () => {
    const second = series('2', 'Agua');
    const wrapper = mountSection([series('1', 'Luz'), second]);

    await wrapper.findAll('[data-testid="edit-recurring-expense"]')[1]!.trigger('click');
    await wrapper.findAll('[data-testid="end-recurring-expense"]')[1]!.trigger('click');

    expect(wrapper.emitted('edit')).toEqual([[second]]);
    expect(wrapper.emitted('end')).toEqual([[second]]);
    expect(wrapper.find('#add-recurring-expense').exists()).toBe(false);
  });

  it('explains how to create one when there are none', () => {
    const wrapper = mountSection([]);

    expect(wrapper.findAll('p').map((paragraph) => paragraph.text())).toEqual([
      'No hay gastos recurrentes.',
      'Para crear uno, registra un gasto e indica cada cuántos meses se repite.',
    ]);
    expect(wrapper.find('ul').exists()).toBe(false);
  });
});
