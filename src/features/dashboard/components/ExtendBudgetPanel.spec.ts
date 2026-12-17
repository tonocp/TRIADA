import { extendBudget, getBudgetExtension } from '@/data/repositories';
import type { BudgetExtension } from '@/domain/entities';
import TransactionSheet from '@/shared/components/molecules/TransactionSheet.vue';
import { i18n } from '@/shared/i18n';
import { flushPromises, mount } from '@vue/test-utils';
import Checkbox from 'primevue/checkbox';
import PrimeVue from 'primevue/config';
import Dialog from 'primevue/dialog';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ExtendBudgetPanel from './ExtendBudgetPanel.vue';

const toast = vi.hoisted(() => vi.fn());
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: toast }) }));
vi.mock('@/data/repositories', () => ({ extendBudget: vi.fn(), getBudgetExtension: vi.fn() }));

const rent = {
  group: 'needs' as const,
  categoryId: 'housing',
  amount: 5_000,
  description: 'Alquiler',
  day: 1,
};

function extension(recurring = [rent]): BudgetExtension {
  return {
    source: {
      id: 'source',
      year: 2026,
      monthlyIncome: 100_000,
      currency: 'EUR',
      split: { needs: 50, wants: 30, savings: 20 },
      createdAt: '',
      updatedAt: '',
    },
    monthlyIncome: 200_000,
    recurring,
  };
}

async function mountPanel(props = { year: 2027, needed: true, exists: false }) {
  const wrapper = mount(ExtendBudgetPanel, {
    props,
    global: {
      plugins: [i18n, PrimeVue],
      stubs: { Dialog: { template: '<div><slot name="container" /></div>' } },
    },
  });
  await flushPromises();
  return wrapper;
}

describe('ExtendBudgetPanel', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getBudgetExtension).mockResolvedValue(extension());
  });

  it('stays hidden when the year is covered', async () => {
    const wrapper = await mountPanel({ year: 2026, needed: false, exists: true });

    expect(wrapper.find('.extend-budget').exists()).toBe(false);
    expect(getBudgetExtension).not.toHaveBeenCalled();
  });

  it('only says there is no budget when there is nothing to copy', async () => {
    vi.mocked(getBudgetExtension).mockResolvedValue(null);
    const wrapper = await mountPanel();

    expect(wrapper.get('.extend-budget').text()).toBe(
      i18n.global.t('dashboard.noBudgetForYear', { year: 2027 }),
    );
  });

  it('offers to complete a year that exists without monthly income', async () => {
    const wrapper = await mountPanel({ year: 2027, needed: true, exists: true });
    const title = i18n.global.t('dashboard.completeBudget', { year: 2027 });

    expect(wrapper.get('.extend-budget').text()).toContain(
      i18n.global.t('dashboard.noIncomeForYear', { year: 2027 }),
    );
    expect(wrapper.get('#extend-budget').text()).toBe(title);
    await wrapper.get('#extend-budget').trigger('click');
    expect(wrapper.get('.transaction-sheet-head h2').text()).toBe(title);

    vi.mocked(getBudgetExtension).mockResolvedValue(null);
    await wrapper.setProps({ year: 2025 });
    await flushPromises();
    expect(wrapper.find('.extend-budget').exists()).toBe(false);
  });

  it('creates the year with the reviewed income and the recurring expenses', async () => {
    const wrapper = await mountPanel();
    expect(wrapper.get('#extend-budget').text()).toContain('2027');
    await wrapper.get('#extend-budget').trigger('click');
    const amount = wrapper.get<HTMLInputElement>('#extend-budget-income');
    expect(amount.element.value).toBe('2000.00');

    await amount.setValue('2100');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(extendBudget).toHaveBeenCalledWith(2027, {
      monthlyIncome: 210_000,
      includeRecurring: true,
    });
    expect(wrapper.emitted('extended')).toHaveLength(1);
    expect(wrapper.findComponent(TransactionSheet).props('visible')).toBe(false);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success' }));
  });

  it('focuses the income when the sheet opens and closes when it is dismissed', async () => {
    const wrapper = await mountPanel();
    await wrapper.get('#extend-budget').trigger('click');
    const dialog = wrapper.findComponent(Dialog);
    const focus = vi.spyOn(wrapper.get<HTMLInputElement>('#extend-budget-income').element, 'focus');
    dialog.vm.$emit('show');
    await flushPromises();
    expect(focus).toHaveBeenCalled();

    dialog.vm.$emit('update:visible', false);
    await flushPromises();
    expect(wrapper.findComponent(TransactionSheet).props('visible')).toBe(false);
  });

  it('lets the recurring expenses be left out', async () => {
    const wrapper = await mountPanel();
    await wrapper.get('#extend-budget').trigger('click');
    wrapper.findComponent(Checkbox).vm.$emit('update:modelValue', false);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(vi.mocked(extendBudget).mock.calls[0]![1].includeRecurring).toBe(false);
  });

  it('does not offer the recurring option when there are none', async () => {
    vi.mocked(getBudgetExtension).mockResolvedValue(extension([]));
    const wrapper = await mountPanel();
    await wrapper.get('#extend-budget').trigger('click');

    expect(wrapper.findComponent(Checkbox).exists()).toBe(false);
  });

  it('keeps the sheet open and explains a failed save', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(extendBudget).mockRejectedValue(new Error('full'));
    const wrapper = await mountPanel();
    await wrapper.get('#extend-budget').trigger('click');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.emitted('extended')).toBeUndefined();
    const sheet = wrapper.findComponent(TransactionSheet);
    expect(sheet.props()).toMatchObject({ visible: true, busy: false });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
    await wrapper.get('.transaction-sheet-footer button').trigger('click');
    await flushPromises();
    expect(sheet.props('visible')).toBe(false);
    log.mockRestore();
  });

  it('ignores an answer for a year that is no longer shown', async () => {
    let answer!: (value: BudgetExtension | null) => void;
    vi.mocked(getBudgetExtension)
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
      .mockResolvedValueOnce(null);
    const wrapper = await mountPanel();
    await wrapper.setProps({ year: 2026 });
    answer(extension());
    await flushPromises();

    expect(wrapper.find('#extend-budget').exists()).toBe(false);
  });

  it('saves once when the sheet is submitted twice in a row', async () => {
    const wrapper = await mountPanel();
    await wrapper.get('#extend-budget').trigger('click');
    const form = wrapper.get('form');
    await Promise.all([form.trigger('submit'), form.trigger('submit')]);
    await flushPromises();

    expect(extendBudget).toHaveBeenCalledTimes(1);
  });

  it('reads the offer again when the data of the same year changes', async () => {
    const wrapper = await mountPanel({ year: 2027, needed: true, exists: true });
    expect(wrapper.find('#extend-budget').exists()).toBe(true);

    vi.mocked(getBudgetExtension).mockResolvedValue(null);
    await wrapper.setProps({ revision: 1 });
    await flushPromises();

    expect(wrapper.find('.extend-budget').exists()).toBe(false);
  });

  it('logs when the previous budget cannot be read', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(getBudgetExtension).mockRejectedValue(new Error('closed'));

    expect((await mountPanel()).find('#extend-budget').exists()).toBe(false);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
