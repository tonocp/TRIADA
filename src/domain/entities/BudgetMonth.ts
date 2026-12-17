import type { BudgetAllocation } from './BudgetAllocation';
import type { BudgetSplit } from './BudgetSplit';
import type { OneOffIncome } from './OneOffIncome';

export interface BudgetMonth {
  id: string;
  budgetYearId: string;
  month: number;
  year: number;
  monthlyIncome: number;
  split?: BudgetSplit;
  oneOffIncomes?: OneOffIncome[];
  allocations: BudgetAllocation[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateBudgetMonthInput {
  budgetYearId: string;
  month: number;
  year: number;
  monthlyIncome?: number;
}
