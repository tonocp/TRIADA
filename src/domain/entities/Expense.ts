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
  createdAt: string;
  updatedAt: string;
}

export interface CreateExpenseInput {
  budgetMonthId: string;
  group: GroupType;
  categoryId?: CategoryId;
  amount: number;
  description: string;
  date?: string;
  isRecurring?: boolean;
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
