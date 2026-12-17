import { describe, expect, it } from 'vitest';
import { recurringToCopy, type RecurringExpenseTemplate } from './RecurringContinuation';

const template = (amount: number, description = ''): RecurringExpenseTemplate => ({
  group: 'needs',
  categoryId: 'housing',
  amount,
  description,
  day: 1,
});

describe('recurringToCopy', () => {
  it('pairs look-alike series one to one, equal amounts first', () => {
    const source = [template(1_500), template(1_000)];
    expect(recurringToCopy(source, [template(1_000)])).toEqual([template(1_500)]);
    expect(recurringToCopy(source, [template(1_000), template(1_700)])).toEqual([]);
  });

  it('copies series that differ in their description', () => {
    const source = [template(1_000, 'Luz')];
    expect(recurringToCopy(source, [template(1_000, 'Agua')])).toEqual(source);
  });
});
