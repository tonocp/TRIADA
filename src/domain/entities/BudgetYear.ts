import type { SupportedCurrency } from '@/shared/composables/useCurrency';
import type { BudgetSplit } from './BudgetSplit';
import type { CategoryId } from './Category';
import type { GroupType } from './Group';

export interface BudgetYear {
  id: string;
  monthlyIncome: number;
  year: number;
  currency: SupportedCurrency;
  split: BudgetSplit;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBudgetYearInput {
  monthlyIncome: number;
  year: number;
  currency: SupportedCurrency;
  split?: BudgetSplit;
}

export interface UpdateMonthlyIncomeFromMonthInput {
  budgetYearId: string;
  fromMonth: number;
  monthlyIncome: number;
  split: BudgetSplit;
}

export interface UpdateBudgetSplitInput {
  budgetYearId: string;
  split: BudgetSplit;
}

export interface RecurringExpenseTemplate {
  group: GroupType;
  categoryId: CategoryId;
  amount: number;
  description: string;
  day: number;
}

export interface BudgetExtension {
  source: BudgetYear;
  monthlyIncome: number;
  recurring: RecurringExpenseTemplate[];
}

export interface FundBudgetYearInput extends CreateBudgetYearInput {
  recurring: RecurringExpenseTemplate[];
}
