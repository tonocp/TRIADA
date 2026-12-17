import type {
  BudgetAllocation,
  BudgetExtension,
  BudgetMonth,
  BudgetSplit,
  BudgetYear,
  Category,
  CategoryId,
  CreateBudgetAllocationInput,
  CreateBudgetMonthInput,
  CreateCategoryInput,
  CreateExpenseInput,
  DeleteExpenseInput,
  EndRecurringSeriesInput,
  Expense,
  FindRecurringOccurrenceInput,
  FundBudgetYearInput,
  GroupType,
  OneOffIncome,
  SaveOneOffIncomeInput,
  UpdateBudgetSplitInput,
  UpdateCategoryNameInput,
  UpdateExpenseInput,
  UpdateMonthlyIncomeFromMonthInput,
} from '@/domain/entities';
import type { SupportedCurrency } from '@/shared/composables/useCurrency';
import type { BudgetDatabaseSnapshot } from './BudgetRepository.snapshot';

export interface BudgetRepository {
  getLatestBudgetYear(maxYear?: number): Promise<BudgetYear | null>;
  getBudgetYearByYear(year: number): Promise<BudgetYear | null>;
  createBudgetMonth(input: CreateBudgetMonthInput): Promise<BudgetMonth>;
  getBudgetMonth(budgetYearId: string, month: number): Promise<BudgetMonth | null>;
  saveOneOffIncome(input: SaveOneOffIncomeInput): Promise<OneOffIncome>;
  deleteOneOffIncome(id: string): Promise<void>;
  createBudgetAllocation(input: CreateBudgetAllocationInput): Promise<BudgetAllocation>;
  addExpense(input: CreateExpenseInput): Promise<Expense>;
  updateExpense(input: UpdateExpenseInput): Promise<Expense>;
  deleteExpense(input: DeleteExpenseInput): Promise<void>;
  findRecurringOccurrence(input: FindRecurringOccurrenceInput): Promise<Expense | null>;
  endRecurringSeries(input: EndRecurringSeriesInput): Promise<boolean>;
  updateMonthlyIncomeFromMonth(input: UpdateMonthlyIncomeFromMonthInput): Promise<void>;
  updateBudgetSplitForYear(input: UpdateBudgetSplitInput): Promise<void>;
  getExpensesByMonthAndGroup(budgetMonthId: string, group: GroupType): Promise<Expense[]>;
  getExpensesByYear(budgetYearId: string): Promise<Expense[]>;
  getCategoriesByGroup(
    group: GroupType,
    options?: { includeInactive?: boolean },
  ): Promise<Category[]>;
  createCategory(input: CreateCategoryInput): Promise<Category>;
  updateCategoryName(input: UpdateCategoryNameInput): Promise<void>;
  softDeleteCategoryAndReassign(input: {
    group: GroupType;
    categoryId: CategoryId;
    replacementCategoryId: CategoryId;
  }): Promise<void>;
  getAllocationsByMonth(budgetMonthId: string): Promise<BudgetAllocation[]>;
  createYearWithAllocations(
    monthlyIncome: number,
    year: number,
    currency: SupportedCurrency,
    split?: BudgetSplit,
  ): Promise<{ budgetYear: BudgetYear; months: BudgetMonth[] }>;
  getBudgetExtension(year: number): Promise<BudgetExtension | null>;
  fundBudgetYear(input: FundBudgetYearInput): Promise<void>;
  exportDatabase(): Promise<BudgetDatabaseSnapshot>;
  importDatabase(snapshot: unknown): Promise<void>;
  clearDatabase(): Promise<void>;
}
