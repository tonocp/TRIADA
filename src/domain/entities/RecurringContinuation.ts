import type { CategoryId } from './Category';
import type { GroupType } from './Group';
import { isSameCadence, type Cadence } from './Recurrence';

export interface RecurringExpenseTemplate {
  group: GroupType;
  categoryId: CategoryId;
  amount: number;
  description: string;
  day: number;
  cadence: Cadence;
}

function isLookAlike(left: RecurringExpenseTemplate, right: RecurringExpenseTemplate): boolean {
  return (
    left.group === right.group &&
    left.categoryId === right.categoryId &&
    left.description === right.description &&
    isSameCadence(left.cadence, right.cadence)
  );
}

export function recurringToCopy<T extends RecurringExpenseTemplate>(
  source: T[],
  target: RecurringExpenseTemplate[],
): T[] {
  const unmatched = [...target];
  const takeMatch = (item: RecurringExpenseTemplate, sameAmount: boolean): boolean => {
    const index = unmatched.findIndex(
      (other) => isLookAlike(item, other) && (!sameAmount || item.amount === other.amount),
    );
    if (index >= 0) unmatched.splice(index, 1);
    return index >= 0;
  };

  return source.filter((item) => !takeMatch(item, true)).filter((item) => !takeMatch(item, false));
}
