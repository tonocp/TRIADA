import type { BudgetAllocation } from './BudgetAllocation';
import type { OneOffIncome } from './OneOffIncome';

export interface BudgetMonth {
  id: string;
  budgetYearId: string;
  month: number;
  year: number;
  monthlyIncome: number;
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
