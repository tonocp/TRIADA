import { i18n } from '@/shared/i18n';
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import BudgetHero from './BudgetHero.vue';

const buckets = [
  { group: 'needs' as const, spent: 60_000, allocated: 50_000 },
  { group: 'wants' as const, spent: 10_000, allocated: 30_000 },
  { group: 'savings' as const, spent: 0, allocated: 20_000 },
];

function mountHero(
  salary?: number,
  heroBuckets = buckets,
  oneOff?: { count: number; total: number },
) {
  return mount(BudgetHero, {
    props: {
      label: 'Ingreso mensual',
      income: 254_000,
      buckets: heroBuckets,
      ringCaption: 'Registrado',
      ringValue: '0,00 €',
      salary,
      oneOff,
    },
    global: { plugins: [i18n], stubs: { TriadaRing: true } },
  });
}

describe('BudgetHero', () => {
  it('keeps the total as plain text and lets the salary be edited from its own line', async () => {
    const wrapper = mountHero(180_000);
    const salary = wrapper.get('button#edit-monthly-income');

    expect(wrapper.find('button.budget-hero-income').exists()).toBe(false);
    expect(wrapper.get('.budget-hero-income').text()).toContain('2.540,00');
    expect(salary.get('.budget-hero-source-label').text()).toBe('Nómina');
    expect(salary.get('strong').text()).toBe('1.800,00 €');
    expect(salary.element.lastElementChild?.classList.contains('pi-pencil')).toBe(true);
    expect(wrapper.find('#manage-one-off-incomes').exists()).toBe(false);
    expect(salary.attributes('aria-label')).toBe('Editar nómina (1.800,00 €)');
    expect(salary.find('.pi-pencil').exists()).toBe(true);
    await salary.trigger('click');
    expect(wrapper.emitted('edit-income')).toHaveLength(1);
  });

  it('puts the salary and one-off lines beside the label and the figure', () => {
    const head = mountHero(180_000, buckets, { count: 1, total: 5_000 }).get('.budget-hero-head');

    expect(head.get('.budget-hero-title .budget-hero-label').text()).toBe('Ingreso mensual');
    expect(head.find('.budget-hero-title .budget-hero-income').exists()).toBe(true);
    expect(head.findAll('.budget-hero-sources > button')).toHaveLength(2);
  });

  it('groups the one-off incomes in a line under the salary that opens their list', async () => {
    const wrapper = mountHero(180_000, buckets, { count: 2, total: 57_900 });
    const [salary, oneOff] = wrapper.findAll('.budget-hero-sources > button');

    expect(salary!.attributes('id')).toBe('edit-monthly-income');
    expect(oneOff!.attributes('id')).toBe('manage-one-off-incomes');
    expect(oneOff!.get('.budget-hero-source-label').text()).toBe('Puntuales (2)');
    expect(oneOff!.get('strong').text()).toBe('579,00 €');
    expect(oneOff!.attributes('aria-label')).toBe('Editar ingresos puntuales (579,00 €)');
    expect(oneOff!.find('.pi-pencil').exists()).toBe(true);
    await oneOff!.trigger('click');
    expect(wrapper.emitted('edit-one-off')).toHaveLength(1);
    expect(wrapper.emitted('edit-income')).toBeUndefined();
  });

  it('shows no salary line without a salary', () => {
    const wrapper = mountHero();

    expect(wrapper.find('.budget-hero-sources').exists()).toBe(false);
    expect(wrapper.get('.budget-hero-income').text()).toContain('2.540,00');
  });

  it('warns about each group over its budget and shows how the budget is split', async () => {
    const card = document.createElement('div');
    card.id = 'group-card-needs';
    card.scrollIntoView = vi.fn();
    document.body.append(card);
    const wrapper = mountHero(undefined);

    const overages = wrapper.findAll('.budget-overage');
    expect(overages).toHaveLength(1);
    expect(overages[0]!.text()).toContain('100,00');
    await overages[0]!.trigger('click');
    expect(card.dataset.targeted).toBe('');
    expect(card.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
    expect(wrapper.get('[data-group="needs"] .budget-hero-legend-pct').text()).toBe('· 50%');
    card.remove();
  });

  it('leaves out the split when nothing is allocated', () => {
    const wrapper = mountHero(undefined, [{ group: 'needs', spent: 0, allocated: 0 }]);

    expect(wrapper.find('.budget-overage').exists()).toBe(false);
    expect(wrapper.find('.budget-hero-legend-pct').exists()).toBe(false);
  });
});
