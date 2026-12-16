import {
  allocateBudget,
  GROUP_ORDER,
  periodOfDate,
  type BudgetMonth,
  type BudgetYear,
} from '@/domain/entities';
import { indexedDbBudgetRepository } from './BudgetRepository.indexeddb';

export const {
  createBudgetYear,
  getLatestBudgetYear,
  getBudgetYearByYear,
  createBudgetMonth,
  getBudgetMonth,
  saveOneOffIncome,
  deleteOneOffIncome,
  createBudgetAllocation,
  addExpenseToAllocation,
  addExpense,
  updateExpense,
  deleteExpense,
  updateMonthlyIncomeFromMonth,
  updateBudgetSplitForYear,
  getExpensesByMonthAndGroup,
  getExpensesByYear,
  getCategoriesByGroup,
  createCategory,
  updateCategoryName,
  softDeleteCategoryAndReassign,
  getAllocationsByMonth,
  createYearWithAllocations,
  getBudgetExtension,
  fundBudgetYear,
  exportDatabase,
  importDatabase,
} = indexedDbBudgetRepository;

export async function budgetExists(): Promise<boolean> {
  return (await getLatestBudgetYear()) !== null;
}

export async function getActiveBudgetYear(): Promise<BudgetYear | null> {
  const currentYear = new Date().getFullYear();
  return (
    (await getBudgetYearByYear(currentYear)) ??
    (await getLatestBudgetYear(currentYear)) ??
    (await getLatestBudgetYear())
  );
}

export async function ensureBudgetForMovement(
  date: string,
  reference: BudgetYear | null,
): Promise<{ budget: BudgetYear; month: BudgetMonth }> {
  const { year, month } = periodOfDate(date);
  const budget = await getBudgetYearByYear(year);
  if (!budget) {
    const defaults = reference ?? (await getActiveBudgetYear());
    const created = await createYearWithAllocations(
      0,
      year,
      defaults?.currency ?? 'EUR',
      defaults?.split,
    );
    return { budget: created.budgetYear, month: created.months[month - 1]! };
  }

  const target = await getBudgetMonth(budget.id, month);
  if (target?.allocations.length === GROUP_ORDER.length) return { budget, month: target };

  const record = target ?? (await createBudgetMonth({ budgetYearId: budget.id, year, month }));
  const split = allocateBudget(record.monthlyIncome, budget.split);
  const allocations = [...record.allocations];
  for (const group of GROUP_ORDER) {
    if (!record.allocations.some((allocation) => allocation.group === group)) {
      allocations.push(
        await createBudgetAllocation({ budgetMonthId: record.id, group, allocated: split[group] }),
      );
    }
  }
  return { budget, month: { ...record, allocations } };
}

export async function extendBudget(
  year: number,
  input: { monthlyIncome: number; includeRecurring: boolean },
): Promise<void> {
  const extension = await getBudgetExtension(year);
  if (!extension) throw new Error(`No budget to extend to ${year}`);

  const { currency, split } = extension.source;
  await fundBudgetYear({
    year,
    currency,
    split,
    monthlyIncome: input.monthlyIncome,
    recurring: input.includeRecurring ? extension.recurring : [],
  });
}
