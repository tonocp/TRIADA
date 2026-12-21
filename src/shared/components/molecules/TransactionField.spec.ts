import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TransactionField from './TransactionField.vue';

describe('TransactionField', () => {
  afterEach(() => vi.restoreAllMocks());

  it('accepts the number Vue reads from a number input without warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const wrapper = mount(TransactionField, {
      props: {
        id: 'months',
        label: 'Meses',
        type: 'number',
        modelValue: '',
        'onUpdate:modelValue': (value: string | number) => wrapper.setProps({ modelValue: value }),
      },
    });

    await wrapper.get('input').setValue('4');

    expect(wrapper.props('modelValue')).toBe(4);
    expect(warn).not.toHaveBeenCalled();
  });
});
