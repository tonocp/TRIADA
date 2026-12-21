import { describe, expect, it } from 'vitest';
import { recurringToCopy, type RecurringExpenseTemplate } from './RecurringContinuation';

const template = (
  amount: number,
  description = '',
  intervalMonths = 1,
  month = 1,
): RecurringExpenseTemplate => ({
  group: 'needs',
  categoryId: 'housing',
  amount,
  description,
  day: 1,
  cadence: { start: { year: 2026, month }, intervalMonths },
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

  it('copies series that are paid in other months', () => {
    const yearly = template(1_000, 'Seguro', 12, 3);
    expect(recurringToCopy([yearly], [template(1_000, 'Seguro')])).toEqual([yearly]);
    expect(recurringToCopy([yearly], [template(1_000, 'Seguro', 12, 9)])).toEqual([yearly]);
    expect(recurringToCopy([yearly], [template(1_000, 'Seguro', 12, 3)])).toEqual([]);
  });
});
