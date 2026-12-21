import type { CategoryId } from './Category';
import type { GroupType } from './Group';

export interface Expense {
  id: string;
  budgetMonthId: string;
  group: GroupType;
  categoryId: CategoryId;
  amount: number;
  description: string;
  date?: string;
  recurringRuleId: string | null;
  repeatMonths?: number;
  createdAt: string;
  updatedAt: string;
}

export function isMonthlyRecurring({ recurringRuleId, repeatMonths }: Expense): boolean {
  return recurringRuleId !== null && !repeatMonths;
}

export function isPeriodicPayment(expense: Expense | null): expense is Expense & { date: string } {
  return !!expense?.repeatMonths && !!expense.date;
}

export interface CreateExpenseInput {
  budgetMonthId: string;
  group: GroupType;
  categoryId?: CategoryId;
  amount: number;
  description: string;
  date?: string;
  isRecurring?: boolean;
  repeatMonths?: number;
}

export interface UpdateExpenseInput {
  expenseId: string;
  amount: number;
  description: string;
  group?: GroupType;
  categoryId?: CategoryId;
  applyToFuture?: boolean;
}

export interface FindRecurringOccurrenceInput {
  ruleId: string;
  year: number;
  month: number;
  onlyMonth: boolean;
}

export type EndRecurringSeriesInput = Omit<FindRecurringOccurrenceInput, 'onlyMonth'>;

export interface DeleteExpenseInput {
  expenseId: string;
  applyToFuture?: boolean;
}
