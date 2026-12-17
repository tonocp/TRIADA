import type { BudgetMonth } from './BudgetMonth';
import type { BudgetYear, CreateBudgetYearInput } from './BudgetYear';
import type { CategoryId } from './Category';
import type { GroupType } from './Group';

export interface RecurringExpenseTemplate {
  group: GroupType;
  categoryId: CategoryId;
  amount: number;
  description: string;
  day: number;
}

export interface ExtensionSource {
  source: BudgetYear;
  monthlyIncome: number;
}

export interface BudgetExtension extends ExtensionSource {
  recurring: RecurringExpenseTemplate[];
}

export interface FundBudgetYearInput extends CreateBudgetYearInput {
  recurring: RecurringExpenseTemplate[];
}

type MonthFunding = Pick<BudgetMonth, 'budgetYearId' | 'year' | 'month' | 'monthlyIncome'>;

export function findExtensionSource(
  year: number,
  years: BudgetYear[],
  months: MonthFunding[],
): ExtensionSource | null {
  const funded = months
    .filter((month) => month.monthlyIncome > 0)
    .sort((left, right) => right.year - left.year || right.month - left.month);
  if (funded.some((month) => month.year === year)) return null;

  const latest = funded.find((month) => month.year < year);
  const source = years.find((item) => item.id === latest?.budgetYearId);
  return latest && source ? { source, monthlyIncome: latest.monthlyIncome } : null;
}

function isLookAlike(left: RecurringExpenseTemplate, right: RecurringExpenseTemplate): boolean {
  return (
    left.group === right.group &&
    left.categoryId === right.categoryId &&
    left.description === right.description
  );
}

export function recurringToCopy(
  source: RecurringExpenseTemplate[],
  target: RecurringExpenseTemplate[],
): RecurringExpenseTemplate[] {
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
