import { i18n } from '@/shared/i18n';
import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it } from 'vitest';
import MovementList, { type MovementItem } from './MovementList.vue';

const items: MovementItem<{ key: string }>[] = [
  {
    id: 'a',
    source: { key: 'a' },
    title: 'Supermercado',
    amount: 10_050,
    detail: '3 jun 2026',
    tags: [
      { label: 'Alimentación', tone: 'category' },
      { label: 'Cada mes', tone: 'repeat' },
    ],
  },
  { id: 'b', source: { key: 'b' }, title: 'Luz', amount: 6_000, detail: '5 jun 2026' },
];

function mountList() {
  return mount(MovementList, {
    props: {
      items,
      editLabel: (item: MovementItem<unknown>) => `Editar ${item.title}`,
      deleteLabel: (item: MovementItem<unknown>) => `Eliminar ${item.title}`,
      testIds: {
        list: 'movements',
        row: 'movement',
        edit: 'edit-movement',
        delete: 'delete-movement',
      },
    },
    global: { plugins: [i18n, PrimeVue] },
  });
}

describe('MovementList', () => {
  it('shows each movement as its concept, its amount and detail, and its tags', () => {
    const wrapper = mountList();
    const [first, second] = wrapper.findAll('[data-testid="movement"]');

    expect(wrapper.get('[data-testid="movements"]').element.tagName).toBe('UL');
    expect(first!.get('.movement-title').text()).toBe('Supermercado');
    expect(first!.get('.movement-amount').text()).toBe('100,50 €');
    expect(first!.get('.movement-detail').text()).toBe('3 jun 2026');
    expect(
      first!.findAll('.movement-tag').map((tag) => [tag.text(), tag.attributes('data-tone')]),
    ).toEqual([
      ['Alimentación', 'category'],
      ['Cada mes', 'repeat'],
    ]);
    expect(second!.find('.movement-tags').exists()).toBe(false);
  });

  it('labels and reports the movement to edit or delete', async () => {
    const wrapper = mountList();
    const edit = wrapper.findAll('[data-testid="edit-movement"]')[1]!;
    const remove = wrapper.findAll('[data-testid="delete-movement"]')[1]!;

    expect(edit.attributes('aria-label')).toBe('Editar Luz');
    expect(remove.attributes('aria-label')).toBe('Eliminar Luz');
    await edit.trigger('click');
    await remove.trigger('click');

    expect(wrapper.emitted('edit')).toEqual([[{ key: 'b' }]]);
    expect(wrapper.emitted('delete')).toEqual([[{ key: 'b' }]]);
  });
});
