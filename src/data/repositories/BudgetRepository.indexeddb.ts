import {
  getIndexedDb,
  indexedDbIndexes,
  indexedDbStores,
  initDatabase as initIndexedDb,
} from '@/data/database/indexeddb';
import { generateUUID, getCurrentTimestamp } from '@/data/database/utils';
import type {
  AddExpenseToAllocationInput,
  BudgetAllocation,
  BudgetExtension,
  BudgetMonth,
  BudgetSplit,
  BudgetYear,
  Category,
  CategoryId,
  CreateBudgetAllocationInput,
  CreateBudgetMonthInput,
  CreateBudgetYearInput,
  CreateExpenseInput,
  DeleteExpenseInput,
  Expense,
  FundBudgetYearInput,
  OneOffIncome,
  RecurringExpenseTemplate,
  SaveOneOffIncomeInput,
  UpdateBudgetSplitInput,
  UpdateExpenseInput,
  UpdateMonthlyIncomeFromMonthInput,
} from '@/domain/entities';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_CATEGORIES_BY_GROUP,
  DEFAULT_GROUP_SPLIT,
  GROUP_ORDER,
  allocateBudget,
  compareGroups,
  isBudgetSplit,
  isDefaultCategoryId,
  isValidCategoryForGroup,
  isValidOneOffIncomeFields,
  oneOffIncomeShares,
  parseBudgetSplit,
  periodOfDate,
  type GroupType,
} from '@/domain/entities';
import type { SupportedCurrency } from '@/shared/composables/useCurrency';
import { dateInPeriod } from '@/shared/utils/period';
import {
  assertValidBudgetDatabaseSnapshot,
  createBudgetDatabaseSnapshot,
  type BudgetDatabaseSnapshot,
  type BudgetDatabaseSnapshotData,
} from './BudgetRepository.snapshot';
import type { BudgetRepository } from './BudgetRepository.types';

const APP_VERSION = '0.0.1';

interface BudgetYearRow {
  id: string;
  monthly_income: number;
  year: number;
  currency: SupportedCurrency;
  split?: unknown;
  created_at: string;
  updated_at: string;
}

function toBudgetYear(row: BudgetYearRow): BudgetYear {
  return {
    id: row.id,
    monthlyIncome: row.monthly_income,
    year: row.year,
    currency: row.currency,
    split: parseBudgetSplit(row.split),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface BudgetMonthRow {
  id: string;
  budget_year_id: string;
  month: number;
  year: number;
  monthly_income: number;
  created_at: string;
  updated_at: string;
}

interface BudgetAllocationRow {
  id: string;
  budget_month_id: string;
  group: GroupType;
  allocated: number;
  spent: number;
  created_at: string;
  updated_at: string;
}

interface ExpenseRow {
  id: string;
  budget_month_id: string;
  group: GroupType;
  category_id: CategoryId;
  amount: number;
  description: string;
  date?: string;
  recurring_rule_id: string | null;
  created_at: string;
  updated_at: string;
}

interface RecurringExpenseRuleRow {
  id: string;
  budget_year_id: string;
  group: GroupType;
  category_id: CategoryId;
  amount: number;
  description: string;
  start_year: number;
  start_month: number;
  end_year: number | null;
  end_month: number | null;
  created_at: string;
  updated_at: string;
}

interface CategoryRow {
  id: CategoryId;
  group: GroupType;
  order: number;
  name?: string;
  is_default: boolean;
  is_active: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

function toBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return value !== 0;
  }

  return false;
}

function normalizeCategorySnapshotRow(row: Record<string, unknown>): CategoryRow {
  const id = String(row.id ?? '') as CategoryId;
  const group = String(row.group ?? row.group_name ?? 'needs') as GroupType;
  const orderValue = row.order ?? row.order_index;
  const order = typeof orderValue === 'number' && Number.isFinite(orderValue) ? orderValue : 0;
  const createdAt = String(row.created_at ?? getCurrentTimestamp());
  const updatedAt = String(row.updated_at ?? createdAt);

  return {
    id,
    group,
    order,
    name: typeof row.name === 'string' ? row.name : undefined,
    is_default: toBoolean(row.is_default),
    is_active: toBoolean(row.is_active),
    deleted_at: typeof row.deleted_at === 'string' ? row.deleted_at : null,
    created_at: createdAt,
    updated_at: updatedAt,
  };
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function toTimestamp(value: string): number {
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}

async function insertBudgetYear(row: BudgetYearRow): Promise<void> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetYears, 'readwrite');
  tx.objectStore(indexedDbStores.budgetYears).put(row);
  await transactionDone(tx);
}

async function insertBudgetMonth(row: BudgetMonthRow): Promise<void> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetMonths, 'readwrite');
  tx.objectStore(indexedDbStores.budgetMonths).put(row);
  await transactionDone(tx);
}

async function insertBudgetAllocation(row: BudgetAllocationRow): Promise<void> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetAllocations, 'readwrite');
  tx.objectStore(indexedDbStores.budgetAllocations).put(row);
  await transactionDone(tx);
}

async function insertExpense(row: ExpenseRow): Promise<void> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetExpenses, 'readwrite');
  tx.objectStore(indexedDbStores.budgetExpenses).put(row);
  await transactionDone(tx);
}

async function insertRecurringExpenseRule(row: RecurringExpenseRuleRow): Promise<void> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.recurringExpenseRules, 'readwrite');
  tx.objectStore(indexedDbStores.recurringExpenseRules).put(row);
  await transactionDone(tx);
}

async function insertCategory(row: CategoryRow): Promise<void> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.expenseCategories, 'readwrite');
  tx.objectStore(indexedDbStores.expenseCategories).put(row);
  await transactionDone(tx);
}

async function readAllBudgetYears(): Promise<BudgetYearRow[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetYears, 'readonly');
  const result = (await requestToPromise(
    tx.objectStore(indexedDbStores.budgetYears).getAll(),
  )) as BudgetYearRow[];
  await transactionDone(tx);
  return result;
}

async function readAllCategoryRows(): Promise<CategoryRow[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.expenseCategories, 'readonly');
  const result = (await requestToPromise(
    tx.objectStore(indexedDbStores.expenseCategories).getAll(),
  )) as CategoryRow[];
  await transactionDone(tx);
  return result;
}

async function findCategoryRowById(categoryId: CategoryId): Promise<CategoryRow | null> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.expenseCategories, 'readonly');
  const row = (await requestToPromise(
    tx.objectStore(indexedDbStores.expenseCategories).get(categoryId),
  )) as CategoryRow | undefined;
  await transactionDone(tx);
  return row ?? null;
}

async function findBudgetMonthRow(
  budgetYearId: string,
  month: number,
): Promise<BudgetMonthRow | null> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetMonths, 'readonly');
  const store = tx.objectStore(indexedDbStores.budgetMonths);
  const index = store.index(indexedDbIndexes.budgetMonthByYearMonth);
  const rows = (await requestToPromise(
    index.getAll(IDBKeyRange.only([budgetYearId, month])),
  )) as BudgetMonthRow[];
  await transactionDone(tx);
  return rows[0] ?? null;
}

async function readAllocationRowsByMonth(budgetMonthId: string): Promise<BudgetAllocationRow[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetAllocations, 'readonly');
  const store = tx.objectStore(indexedDbStores.budgetAllocations);
  const index = store.index(indexedDbIndexes.allocationsByMonth);
  const rows = (await requestToPromise(
    index.getAll(IDBKeyRange.only(budgetMonthId)),
  )) as BudgetAllocationRow[];
  await transactionDone(tx);
  return rows;
}

async function readOneOffIncomesByMonth(budgetMonthId: string): Promise<OneOffIncome[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.oneOffIncomes, 'readonly');
  const index = tx
    .objectStore(indexedDbStores.oneOffIncomes)
    .index(indexedDbIndexes.incomesByMonth);
  const rows = (await requestToPromise(
    index.getAll(IDBKeyRange.only(budgetMonthId)),
  )) as OneOffIncome[];
  await transactionDone(tx);
  return rows;
}

async function writeAllocations(
  months: { id: string; monthly_income: number }[],
  split: BudgetSplit,
  now: string,
): Promise<void> {
  for (const month of months) {
    const allocated = allocateBudget(month.monthly_income, split);
    const allocations = await readAllocationRowsByMonth(month.id);
    for (const allocation of allocations) {
      await insertBudgetAllocation({
        ...allocation,
        allocated: allocated[allocation.group],
        updated_at: now,
      });
    }
  }
}

async function readExpenseRowsByMonthAndGroup(
  budgetMonthId: string,
  group: GroupType,
): Promise<ExpenseRow[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetExpenses, 'readonly');
  const store = tx.objectStore(indexedDbStores.budgetExpenses);
  const index = store.index(indexedDbIndexes.expensesByMonthGroup);
  const rows = (await requestToPromise(
    index.getAll(IDBKeyRange.only([budgetMonthId, group])),
  )) as ExpenseRow[];
  await transactionDone(tx);
  return rows;
}

async function findExpenseRowById(expenseId: string): Promise<ExpenseRow | null> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetExpenses, 'readonly');
  const row = (await requestToPromise(
    tx.objectStore(indexedDbStores.budgetExpenses).get(expenseId),
  )) as ExpenseRow | undefined;
  await transactionDone(tx);
  return row ?? null;
}

async function deleteExpenseRow(expenseId: string): Promise<void> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetExpenses, 'readwrite');
  tx.objectStore(indexedDbStores.budgetExpenses).delete(expenseId);
  await transactionDone(tx);
}

async function findRecurringExpenseRuleById(
  ruleId: string,
): Promise<RecurringExpenseRuleRow | null> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.recurringExpenseRules, 'readonly');
  const row = (await requestToPromise(
    tx.objectStore(indexedDbStores.recurringExpenseRules).get(ruleId),
  )) as RecurringExpenseRuleRow | undefined;
  await transactionDone(tx);
  return row ?? null;
}

async function readExpenseRowsByRuleId(ruleId: string): Promise<ExpenseRow[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetExpenses, 'readonly');
  const store = tx.objectStore(indexedDbStores.budgetExpenses);
  const index = store.index(indexedDbIndexes.expensesByRule);
  const rows = (await requestToPromise(index.getAll(IDBKeyRange.only(ruleId)))) as ExpenseRow[];
  await transactionDone(tx);
  return rows;
}

function mapAllocationRow(row: BudgetAllocationRow): BudgetAllocation {
  return {
    id: row.id,
    budgetMonthId: row.budget_month_id,
    group: row.group,
    allocated: row.allocated,
    spent: row.spent,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMonthRow(row: BudgetMonthRow, allocations: BudgetAllocation[]): BudgetMonth {
  return {
    id: row.id,
    budgetYearId: row.budget_year_id,
    month: row.month,
    year: row.year,
    monthlyIncome: row.monthly_income ?? 0,
    allocations,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapExpenseRow(row: ExpenseRow): Expense {
  return {
    id: row.id,
    budgetMonthId: row.budget_month_id,
    group: row.group,
    categoryId: row.category_id,
    amount: row.amount,
    description: row.description,
    date: row.date,
    recurringRuleId: row.recurring_rule_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCategoryRow(row: CategoryRow): Category {
  return {
    id: row.id,
    group: row.group,
    order: row.order,
    ...(row.name ? { name: row.name } : {}),
    isDefault: row.is_default,
    isActive: row.is_active,
    deletedAt: row.deleted_at,
  };
}

function normalizeCategoryName(name: string): string {
  return name.trim();
}

async function ensureDefaultCategories(): Promise<void> {
  const rows = await readAllCategoryRows();
  const rowIds = new Set(rows.map((row) => row.id));
  const now = getCurrentTimestamp();

  for (const category of DEFAULT_CATEGORIES) {
    if (rowIds.has(category.id)) {
      continue;
    }

    await insertCategory({
      id: category.id,
      group: category.group,
      order: category.order,
      name: undefined,
      is_default: category.isDefault,
      is_active: category.isActive,
      deleted_at: category.deletedAt,
      created_at: now,
      updated_at: now,
    });
  }
}

async function assertActiveCategoryForGroup(
  group: GroupType,
  categoryId: CategoryId,
): Promise<void> {
  await ensureDefaultCategories();

  const category = await findCategoryRowById(categoryId);
  if (!category || category.group !== group || !category.is_active) {
    throw new Error(`Category ${categoryId} does not belong to group ${group}`);
  }
}

function getPreviousMonth(year: number, month: number): { year: number; month: number } {
  if (month > 1) {
    return { year, month: month - 1 };
  }

  return { year: year - 1, month: 12 };
}

async function readAllBudgetMonths(): Promise<BudgetMonthRow[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetMonths, 'readonly');
  const rows = (await requestToPromise(
    tx.objectStore(indexedDbStores.budgetMonths).getAll(),
  )) as BudgetMonthRow[];
  await transactionDone(tx);
  return rows;
}

async function readAllBudgetAllocations(): Promise<BudgetAllocationRow[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetAllocations, 'readonly');
  const rows = (await requestToPromise(
    tx.objectStore(indexedDbStores.budgetAllocations).getAll(),
  )) as BudgetAllocationRow[];
  await transactionDone(tx);
  return rows;
}

async function readAllBudgetExpenses(): Promise<ExpenseRow[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetExpenses, 'readonly');
  const rows = (await requestToPromise(
    tx.objectStore(indexedDbStores.budgetExpenses).getAll(),
  )) as ExpenseRow[];
  await transactionDone(tx);
  return rows;
}

async function readAllRecurringExpenseRules(): Promise<RecurringExpenseRuleRow[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.recurringExpenseRules, 'readonly');
  const rows = (await requestToPromise(
    tx.objectStore(indexedDbStores.recurringExpenseRules).getAll(),
  )) as RecurringExpenseRuleRow[];
  await transactionDone(tx);
  return rows;
}

async function readAllOneOffIncomes(): Promise<OneOffIncome[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.oneOffIncomes, 'readonly');
  const rows = (await requestToPromise(
    tx.objectStore(indexedDbStores.oneOffIncomes).getAll(),
  )) as OneOffIncome[];
  await transactionDone(tx);
  return rows;
}

async function replaceAllData(snapshotData: BudgetDatabaseSnapshotData): Promise<void> {
  const db = await getIndexedDb();
  const stores = [
    indexedDbStores.budgetYears,
    indexedDbStores.budgetMonths,
    indexedDbStores.budgetAllocations,
    indexedDbStores.budgetExpenses,
    indexedDbStores.oneOffIncomes,
    indexedDbStores.recurringExpenseRules,
    indexedDbStores.expenseCategories,
  ];
  const tx = db.transaction(stores, 'readwrite');

  const budgetYearsStore = tx.objectStore(indexedDbStores.budgetYears);
  const budgetMonthsStore = tx.objectStore(indexedDbStores.budgetMonths);
  const budgetAllocationsStore = tx.objectStore(indexedDbStores.budgetAllocations);
  const budgetExpensesStore = tx.objectStore(indexedDbStores.budgetExpenses);
  const incomesStore = tx.objectStore(indexedDbStores.oneOffIncomes);
  const recurringRulesStore = tx.objectStore(indexedDbStores.recurringExpenseRules);
  const categoriesStore = tx.objectStore(indexedDbStores.expenseCategories);

  budgetYearsStore.clear();
  budgetMonthsStore.clear();
  budgetAllocationsStore.clear();
  budgetExpensesStore.clear();
  incomesStore.clear();
  recurringRulesStore.clear();
  categoriesStore.clear();

  for (const row of snapshotData.budget_years) {
    budgetYearsStore.put(row);
  }

  for (const row of snapshotData.budget_months) {
    budgetMonthsStore.put(row);
  }

  for (const row of snapshotData.budget_allocations) {
    budgetAllocationsStore.put(row);
  }

  for (const row of snapshotData.budget_expenses) {
    budgetExpensesStore.put(row);
  }
  for (const row of snapshotData.one_off_incomes ?? []) {
    incomesStore.put(row);
  }

  for (const row of snapshotData.recurring_expense_rules) {
    recurringRulesStore.put(row);
  }

  for (const row of snapshotData.expense_categories) {
    categoriesStore.put(normalizeCategorySnapshotRow(row as Record<string, unknown>));
  }

  await transactionDone(tx);
}

async function hasBudgetMonthsForYear(budgetYearId: string): Promise<boolean> {
  const months = await readAllBudgetMonths();
  return months.some((month) => month.budget_year_id === budgetYearId);
}

function buildYearRow(input: CreateBudgetYearInput, now: string): BudgetYearRow {
  return {
    id: generateUUID(),
    monthly_income: input.monthlyIncome,
    year: input.year,
    currency: input.currency,
    split: parseBudgetSplit(input.split ?? DEFAULT_GROUP_SPLIT),
    created_at: now,
    updated_at: now,
  };
}

function buildMonthRow(year: BudgetYearRow, month: number, now: string): BudgetMonthRow {
  return {
    id: generateUUID(),
    budget_year_id: year.id,
    month,
    year: year.year,
    monthly_income: year.monthly_income,
    created_at: now,
    updated_at: now,
  };
}

function buildAllocationRow(
  budgetMonthId: string,
  group: GroupType,
  allocated: number,
  now: string,
): BudgetAllocationRow {
  return {
    id: generateUUID(),
    budget_month_id: budgetMonthId,
    group,
    allocated,
    spent: 0,
    created_at: now,
    updated_at: now,
  };
}

function buildRecurringSeries(
  template: Omit<RecurringExpenseTemplate, 'day'> & { day?: number },
  start: BudgetMonthRow,
  months: BudgetMonthRow[],
  now: string,
): { rule: RecurringExpenseRuleRow; expenses: ExpenseRow[] } {
  const ruleId = generateUUID();
  const { day } = template;
  const fields = {
    group: template.group,
    category_id: template.categoryId,
    amount: template.amount,
    description: template.description,
    created_at: now,
    updated_at: now,
  };

  return {
    rule: {
      ...fields,
      id: ruleId,
      budget_year_id: start.budget_year_id,
      start_year: start.year,
      start_month: start.month,
      end_year: null,
      end_month: null,
    },
    expenses: months.map((month) => ({
      ...fields,
      id: generateUUID(),
      budget_month_id: month.id,
      recurring_rule_id: ruleId,
      date: day === undefined ? undefined : dateInPeriod(month, day),
    })),
  };
}

async function loadSeriesFrom(
  expense: ExpenseRow,
  ruleId: string,
): Promise<{
  start: BudgetMonthRow | undefined;
  rule: RecurringExpenseRuleRow | null;
  following: ExpenseRow[];
}> {
  const [months, rule, expenses] = await Promise.all([
    readAllBudgetMonths(),
    findRecurringExpenseRuleById(ruleId),
    readExpenseRowsByRuleId(ruleId),
  ]);
  const start = months.find((month) => month.id === expense.budget_month_id);
  const followingMonthIds = new Set(
    months
      .filter(
        (month) => month.budget_year_id === start?.budget_year_id && month.month >= start.month,
      )
      .map((month) => month.id),
  );

  return {
    start,
    rule,
    following: expenses.filter((item) => followingMonthIds.has(item.budget_month_id)),
  };
}

async function rewriteExpense(current: ExpenseRow, next: ExpenseRow): Promise<void> {
  const budgetMonthId = current.budget_month_id;
  if (current.group !== next.group) {
    await indexedDbBudgetRepository.addExpenseToAllocation({
      budgetMonthId,
      group: current.group,
      amount: -current.amount,
    });
    await indexedDbBudgetRepository.addExpenseToAllocation({
      budgetMonthId,
      group: next.group,
      amount: next.amount,
    });
  } else if (current.amount !== next.amount) {
    await indexedDbBudgetRepository.addExpenseToAllocation({
      budgetMonthId,
      group: current.group,
      amount: next.amount - current.amount,
    });
  }

  await insertExpense(next);
}

async function removeExpense(expense: ExpenseRow): Promise<void> {
  await indexedDbBudgetRepository.addExpenseToAllocation({
    budgetMonthId: expense.budget_month_id,
    group: expense.group,
    amount: -expense.amount,
  });
  await deleteExpenseRow(expense.id);
}

export const indexedDbBudgetRepository: BudgetRepository = {
  async createBudgetYear(input: CreateBudgetYearInput): Promise<BudgetYear> {
    await initIndexedDb();

    const row = buildYearRow(input, getCurrentTimestamp());
    await insertBudgetYear(row);
    return toBudgetYear(row);
  },

  async getLatestBudgetYear(maxYear = Infinity): Promise<BudgetYear | null> {
    await initIndexedDb();

    const rows = (await readAllBudgetYears()).filter((row) => row.year <= maxYear);
    if (rows.length === 0) {
      return null;
    }

    const sorted = rows.sort((a, b) => {
      if (b.year !== a.year) {
        return b.year - a.year;
      }

      return toTimestamp(b.created_at) - toTimestamp(a.created_at);
    });

    let latest: BudgetYearRow | undefined;
    for (const row of sorted) {
      const hasMonths = await hasBudgetMonthsForYear(row.id);
      if (hasMonths) {
        latest = row;
        break;
      }
    }

    if (!latest) {
      return null;
    }

    return toBudgetYear(latest);
  },

  async getBudgetYearByYear(year: number): Promise<BudgetYear | null> {
    await initIndexedDb();

    const rows = await readAllBudgetYears();
    const candidates = rows
      .filter((row) => row.year === year)
      .sort((a, b) => toTimestamp(b.created_at) - toTimestamp(a.created_at));

    let found: BudgetYearRow | undefined;
    for (const candidate of candidates) {
      const hasMonths = await hasBudgetMonthsForYear(candidate.id);
      if (hasMonths) {
        found = candidate;
        break;
      }
    }

    if (!found) {
      return null;
    }

    return toBudgetYear(found);
  },

  async createBudgetMonth(input: CreateBudgetMonthInput): Promise<BudgetMonth> {
    await initIndexedDb();

    const id = generateUUID();
    const now = getCurrentTimestamp();
    const resolvedMonthlyIncome =
      input.monthlyIncome ??
      (await readAllBudgetYears()).find((year) => year.id === input.budgetYearId)?.monthly_income ??
      0;

    await insertBudgetMonth({
      id,
      budget_year_id: input.budgetYearId,
      month: input.month,
      year: input.year,
      monthly_income: resolvedMonthlyIncome,
      created_at: now,
      updated_at: now,
    });

    return {
      id,
      budgetYearId: input.budgetYearId,
      month: input.month,
      year: input.year,
      monthlyIncome: resolvedMonthlyIncome,
      allocations: [],
      createdAt: now,
      updatedAt: now,
    };
  },

  async getBudgetMonth(budgetYearId: string, month: number): Promise<BudgetMonth | null> {
    await initIndexedDb();

    const row = await findBudgetMonthRow(budgetYearId, month);
    if (!row) {
      return null;
    }

    const [allocations, incomes] = await Promise.all([
      indexedDbBudgetRepository.getAllocationsByMonth(row.id),
      readOneOffIncomesByMonth(row.id),
    ]);
    const extras = oneOffIncomeShares(incomes);

    return {
      ...mapMonthRow(
        row,
        allocations.map((allocation) => ({
          ...allocation,
          allocated: allocation.allocated + extras[allocation.group],
        })),
      ),
      oneOffIncomes: incomes.sort((left, right) => right.date.localeCompare(left.date)),
    };
  },

  async saveOneOffIncome(input: SaveOneOffIncomeInput): Promise<OneOffIncome> {
    const description = input.description.trim();
    if (
      !isValidOneOffIncomeFields(input) ||
      (input.split !== undefined && !isBudgetSplit(input.split))
    ) {
      throw new Error('Invalid one-off income');
    }
    const period = periodOfDate(input.date);
    const year = await indexedDbBudgetRepository.getBudgetYearByYear(period.year);
    const month = year && (await findBudgetMonthRow(year.id, period.month));
    if (!year || !month) throw new Error('No budget for one-off income date');

    const db = await getIndexedDb();
    const tx = db.transaction(indexedDbStores.oneOffIncomes, 'readwrite');
    const store = tx.objectStore(indexedDbStores.oneOffIncomes);
    const done = transactionDone(tx);
    const existing =
      input.id === undefined
        ? undefined
        : ((await requestToPromise(store.get(input.id))) as OneOffIncome | undefined);
    if (input.id !== undefined && !existing) {
      await done;
      throw new Error('One-off income not found');
    }
    const split = input.split ?? existing?.split ?? year.split;
    const income: OneOffIncome = {
      id: existing?.id ?? generateUUID(),
      budgetMonthId: month.id,
      date: input.date,
      amount: input.amount,
      description,
      split: parseBudgetSplit(split),
    };
    store.put(income);
    await done;
    return income;
  },

  async deleteOneOffIncome(id: string): Promise<void> {
    const db = await getIndexedDb();
    const tx = db.transaction(indexedDbStores.oneOffIncomes, 'readwrite');
    tx.objectStore(indexedDbStores.oneOffIncomes).delete(id);
    await transactionDone(tx);
  },

  async createBudgetAllocation(input: CreateBudgetAllocationInput): Promise<BudgetAllocation> {
    await initIndexedDb();

    const id = generateUUID();
    const now = getCurrentTimestamp();

    await insertBudgetAllocation({
      id,
      budget_month_id: input.budgetMonthId,
      group: input.group,
      allocated: input.allocated,
      spent: 0,
      created_at: now,
      updated_at: now,
    });

    return {
      id,
      budgetMonthId: input.budgetMonthId,
      group: input.group,
      allocated: input.allocated,
      spent: 0,
      createdAt: now,
      updatedAt: now,
    };
  },

  async addExpenseToAllocation(input: AddExpenseToAllocationInput): Promise<BudgetAllocation> {
    await initIndexedDb();

    const rows = await readAllocationRowsByMonth(input.budgetMonthId);
    const existing = rows.find((row) => row.group === input.group);

    if (!existing) {
      throw new Error(
        `Allocation not found for month ${input.budgetMonthId} and group ${input.group}`,
      );
    }

    const now = getCurrentTimestamp();
    const updatedRow: BudgetAllocationRow = {
      ...existing,
      spent: existing.spent + input.amount,
      updated_at: now,
    };

    await insertBudgetAllocation(updatedRow);

    return mapAllocationRow(updatedRow);
  },

  async addExpense(input: CreateExpenseInput): Promise<Expense> {
    await initIndexedDb();

    const now = getCurrentTimestamp();
    const categoryId: CategoryId =
      input.categoryId ?? DEFAULT_CATEGORIES_BY_GROUP[input.group][0] ?? 'housing';

    if (input.categoryId) {
      if (isDefaultCategoryId(categoryId) && !isValidCategoryForGroup(input.group, categoryId)) {
        throw new Error(`Category ${categoryId} does not belong to group ${input.group}`);
      }

      await assertActiveCategoryForGroup(input.group, categoryId);
    }

    if (!input.isRecurring) {
      await indexedDbBudgetRepository.addExpenseToAllocation({
        budgetMonthId: input.budgetMonthId,
        group: input.group,
        amount: input.amount,
      });

      const row: ExpenseRow = {
        id: generateUUID(),
        budget_month_id: input.budgetMonthId,
        group: input.group,
        category_id: categoryId,
        amount: input.amount,
        description: input.description,
        recurring_rule_id: null,
        date: input.date,
        created_at: now,
        updated_at: now,
      };

      await insertExpense(row);
      return mapExpenseRow(row);
    }

    const allMonths = await readAllBudgetMonths();
    const targetMonth = allMonths.find((month) => month.id === input.budgetMonthId);
    if (!targetMonth) {
      throw new Error(`Budget month not found with id ${input.budgetMonthId}`);
    }

    const futureMonths = allMonths
      .filter(
        (month) =>
          month.budget_year_id === targetMonth.budget_year_id && month.month >= targetMonth.month,
      )
      .sort((left, right) => left.month - right.month);

    const { rule, expenses } = buildRecurringSeries(
      {
        group: input.group,
        categoryId,
        amount: input.amount,
        description: input.description,
        day: input.date ? Number(input.date.slice(8)) : undefined,
      },
      targetMonth,
      futureMonths,
      now,
    );
    await insertRecurringExpenseRule(rule);
    for (const expense of expenses) {
      await indexedDbBudgetRepository.addExpenseToAllocation({
        budgetMonthId: expense.budget_month_id,
        group: expense.group,
        amount: expense.amount,
      });
      await insertExpense(expense);
    }

    return mapExpenseRow(expenses[0]!);
  },

  async getExpensesByMonthAndGroup(budgetMonthId: string, group: GroupType): Promise<Expense[]> {
    await initIndexedDb();

    const rows = await readExpenseRowsByMonthAndGroup(budgetMonthId, group);

    return rows
      .map(mapExpenseRow)
      .sort(
        (left, right) =>
          toTimestamp(right.date ?? right.createdAt) - toTimestamp(left.date ?? left.createdAt) ||
          toTimestamp(right.createdAt) - toTimestamp(left.createdAt),
      );
  },

  async getExpensesByYear(budgetYearId: string): Promise<Expense[]> {
    await initIndexedDb();

    const monthIds = new Set(
      (await readAllBudgetMonths())
        .filter((month) => month.budget_year_id === budgetYearId)
        .map((month) => month.id),
    );
    const rows = await readAllBudgetExpenses();

    return rows.filter((row) => monthIds.has(row.budget_month_id)).map(mapExpenseRow);
  },

  async updateExpense(input: UpdateExpenseInput): Promise<Expense> {
    await initIndexedDb();

    const existing = await findExpenseRowById(input.expenseId);

    if (!existing) {
      throw new Error(`Expense not found with id ${input.expenseId}`);
    }

    const nextGroup = input.group ?? existing.group;
    const nextCategoryId = input.categoryId ?? existing.category_id;

    if (input.group || input.categoryId) {
      if (
        isDefaultCategoryId(nextCategoryId) &&
        !isValidCategoryForGroup(nextGroup, nextCategoryId)
      ) {
        throw new Error(`Category ${nextCategoryId} does not belong to group ${nextGroup}`);
      }

      await assertActiveCategoryForGroup(nextGroup, nextCategoryId);
    }

    const now = getCurrentTimestamp();
    const changes = {
      group: nextGroup,
      category_id: nextCategoryId,
      amount: input.amount,
      description: input.description,
      updated_at: now,
    };

    if (existing.recurring_rule_id && input.applyToFuture !== false) {
      const { rule, following } = await loadSeriesFrom(existing, existing.recurring_rule_id);
      if (rule) await insertRecurringExpenseRule({ ...rule, ...changes });
      for (const expense of following) await rewriteExpense(expense, { ...expense, ...changes });

      return mapExpenseRow({ ...existing, ...changes });
    }

    const updatedRow: ExpenseRow = { ...existing, ...changes, recurring_rule_id: null };
    await rewriteExpense(existing, updatedRow);

    return mapExpenseRow(updatedRow);
  },

  async deleteExpense(input: DeleteExpenseInput): Promise<void> {
    await initIndexedDb();

    const existing = await findExpenseRowById(input.expenseId);

    if (!existing) {
      throw new Error(`Expense not found with id ${input.expenseId}`);
    }

    if (existing.recurring_rule_id && input.applyToFuture !== false) {
      const { start, rule, following } = await loadSeriesFrom(existing, existing.recurring_rule_id);
      if (start && rule) {
        const end = getPreviousMonth(start.year, start.month);
        await insertRecurringExpenseRule({
          ...rule,
          end_year: end.year,
          end_month: end.month,
          updated_at: getCurrentTimestamp(),
        });
      }
      for (const expense of following) await removeExpense(expense);

      return;
    }

    await removeExpense(existing);
  },

  async getAllocationsByMonth(budgetMonthId: string): Promise<BudgetAllocation[]> {
    await initIndexedDb();

    const rows = await readAllocationRowsByMonth(budgetMonthId);

    return rows.map(mapAllocationRow).sort((left, right) => compareGroups(left.group, right.group));
  },

  async getCategoriesByGroup(
    group: GroupType,
    options?: { includeInactive?: boolean },
  ): Promise<Category[]> {
    await initIndexedDb();
    await ensureDefaultCategories();

    const rows = await readAllCategoryRows();
    return rows
      .filter((row) => row.group === group && (options?.includeInactive === true || row.is_active))
      .sort((left, right) => left.order - right.order)
      .map(mapCategoryRow);
  },

  async createCategory(input: { group: GroupType; name: string }): Promise<Category> {
    await initIndexedDb();
    await ensureDefaultCategories();

    const name = normalizeCategoryName(input.name);
    if (name.length === 0) {
      throw new Error('Category name cannot be empty');
    }

    const rows = await readAllCategoryRows();
    const duplicated = rows.some(
      (row) =>
        row.group === input.group &&
        row.is_active &&
        row.name &&
        row.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
    );

    if (duplicated) {
      throw new Error(`Category name ${name} already exists in group ${input.group}`);
    }

    const order =
      rows
        .filter((row) => row.group === input.group)
        .reduce((maxOrder, row) => Math.max(maxOrder, row.order), -1) + 1;

    const now = getCurrentTimestamp();
    const category: CategoryRow = {
      id: `custom-${generateUUID()}`,
      group: input.group,
      order,
      name,
      is_default: false,
      is_active: true,
      deleted_at: null,
      created_at: now,
      updated_at: now,
    };

    await insertCategory(category);
    return mapCategoryRow(category);
  },

  async updateCategoryName(input: {
    group: GroupType;
    categoryId: CategoryId;
    name: string;
  }): Promise<void> {
    await initIndexedDb();
    await ensureDefaultCategories();

    const name = normalizeCategoryName(input.name);
    if (name.length === 0) {
      throw new Error('Category name cannot be empty');
    }

    const rows = await readAllCategoryRows();
    const target = rows.find((row) => row.id === input.categoryId);

    if (!target || target.group !== input.group || !target.is_active) {
      throw new Error(`Category ${input.categoryId} does not belong to group ${input.group}`);
    }

    if (target.is_default) {
      throw new Error(`Default category ${input.categoryId} cannot be renamed`);
    }

    const duplicated = rows.some(
      (row) =>
        row.id !== input.categoryId &&
        row.group === input.group &&
        row.is_active &&
        row.name &&
        row.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
    );

    if (duplicated) {
      throw new Error(`Category name ${name} already exists in group ${input.group}`);
    }

    await insertCategory({
      ...target,
      name,
      updated_at: getCurrentTimestamp(),
    });
  },

  async softDeleteCategoryAndReassign(input: {
    group: GroupType;
    categoryId: CategoryId;
    replacementCategoryId: CategoryId;
  }): Promise<void> {
    await initIndexedDb();
    await ensureDefaultCategories();

    if (input.categoryId === input.replacementCategoryId) {
      throw new Error('Replacement category must be different from category to delete');
    }

    const categories = await indexedDbBudgetRepository.getCategoriesByGroup(input.group, {
      includeInactive: true,
    });
    const target = categories.find((category) => category.id === input.categoryId);
    const replacement = categories.find((category) => category.id === input.replacementCategoryId);

    if (!target || !target.isActive) {
      throw new Error(`Category ${input.categoryId} does not belong to group ${input.group}`);
    }

    if (!replacement || !replacement.isActive) {
      throw new Error(
        `Replacement category ${input.replacementCategoryId} does not belong to group ${input.group}`,
      );
    }

    const now = getCurrentTimestamp();
    const db = await getIndexedDb();
    const tx = db.transaction(
      [
        indexedDbStores.expenseCategories,
        indexedDbStores.budgetExpenses,
        indexedDbStores.recurringExpenseRules,
      ],
      'readwrite',
    );

    const categoriesStore = tx.objectStore(indexedDbStores.expenseCategories);
    const expensesStore = tx.objectStore(indexedDbStores.budgetExpenses);
    const rulesStore = tx.objectStore(indexedDbStores.recurringExpenseRules);

    const allExpenses = (await requestToPromise(expensesStore.getAll())) as ExpenseRow[];
    const allRules = (await requestToPromise(rulesStore.getAll())) as RecurringExpenseRuleRow[];

    for (const expense of allExpenses) {
      if (expense.group === input.group && expense.category_id === input.categoryId) {
        expensesStore.put({
          ...expense,
          category_id: input.replacementCategoryId,
          updated_at: now,
        });
      }
    }

    for (const rule of allRules) {
      if (rule.group === input.group && rule.category_id === input.categoryId) {
        rulesStore.put({ ...rule, category_id: input.replacementCategoryId, updated_at: now });
      }
    }

    const targetRow = (await requestToPromise(categoriesStore.get(input.categoryId))) as
      CategoryRow | undefined;

    if (targetRow) {
      categoriesStore.put({
        ...targetRow,
        is_active: false,
        deleted_at: now,
        updated_at: now,
      });
    }

    await transactionDone(tx);
  },

  async updateMonthlyIncomeFromMonth(input: UpdateMonthlyIncomeFromMonthInput): Promise<void> {
    await initIndexedDb();

    const now = getCurrentTimestamp();
    const allMonths = await readAllBudgetMonths();
    const targetMonths = allMonths
      .filter(
        (month) => month.budget_year_id === input.budgetYearId && month.month >= input.fromMonth,
      )
      .sort((left, right) => left.month - right.month);

    for (const month of targetMonths) {
      await insertBudgetMonth({
        ...month,
        monthly_income: input.monthlyIncome,
        updated_at: now,
      });
    }

    await writeAllocations(
      targetMonths.map((month) => ({ id: month.id, monthly_income: input.monthlyIncome })),
      input.split,
      now,
    );
  },

  async updateBudgetSplitForYear(input: UpdateBudgetSplitInput): Promise<void> {
    await initIndexedDb();

    const now = getCurrentTimestamp();
    const split = parseBudgetSplit(input.split);
    const yearRow = (await readAllBudgetYears()).find((year) => year.id === input.budgetYearId);
    if (yearRow) {
      await insertBudgetYear({ ...yearRow, split, updated_at: now });
    }

    const months = (await readAllBudgetMonths()).filter(
      (month) => month.budget_year_id === input.budgetYearId,
    );

    await writeAllocations(months, split, now);
  },

  async createYearWithAllocations(
    monthlyIncome: number,
    year: number,
    currency: SupportedCurrency,
    split?: BudgetSplit,
  ): Promise<{ budgetYear: BudgetYear; months: BudgetMonth[] }> {
    await initIndexedDb();

    const now = getCurrentTimestamp();
    const yearRow = buildYearRow({ monthlyIncome, year, currency, split }, now);
    const budgetYear = toBudgetYear(yearRow);
    const allocatedByGroup = allocateBudget(monthlyIncome, budgetYear.split);
    const months: BudgetMonth[] = [];

    const db = await getIndexedDb();
    const tx = db.transaction(
      [
        indexedDbStores.budgetYears,
        indexedDbStores.budgetMonths,
        indexedDbStores.budgetAllocations,
      ],
      'readwrite',
    );
    const monthsStore = tx.objectStore(indexedDbStores.budgetMonths);
    const allocationsStore = tx.objectStore(indexedDbStores.budgetAllocations);
    tx.objectStore(indexedDbStores.budgetYears).put(yearRow);

    for (let month = 1; month <= 12; month++) {
      const monthRow = buildMonthRow(yearRow, month, now);
      const allocationRows = GROUP_ORDER.map((group) =>
        buildAllocationRow(monthRow.id, group, allocatedByGroup[group], now),
      );

      monthsStore.put(monthRow);
      for (const row of allocationRows) allocationsStore.put(row);
      months.push(mapMonthRow(monthRow, allocationRows.map(mapAllocationRow)));
    }

    await transactionDone(tx);
    return { budgetYear, months };
  },

  async getBudgetExtension(year: number): Promise<BudgetExtension | null> {
    await initIndexedDb();

    const [years, months] = await Promise.all([readAllBudgetYears(), readAllBudgetMonths()]);
    const funded = months
      .filter((month) => month.monthly_income > 0)
      .sort((left, right) => right.year - left.year || right.month - left.month);
    if (funded.some((month) => month.year === year)) return null;

    const latest = funded.find((month) => month.year < year);
    const source = years.find((row) => row.id === latest?.budget_year_id);
    if (!latest || !source) return null;

    const rules = await readAllRecurringExpenseRules();
    const seriesKey = (rule: RecurringExpenseRuleRow) =>
      JSON.stringify([rule.group, rule.category_id, rule.description]);
    const targetYearIds = new Set(years.filter((row) => row.year === year).map((row) => row.id));
    const inTarget: RecurringExpenseRuleRow[] = [];
    const takeFromTarget = (rule: RecurringExpenseRuleRow, sameAmount: boolean): boolean => {
      const index = inTarget.findIndex(
        (item) =>
          seriesKey(item) === seriesKey(rule) && (!sameAmount || item.amount === rule.amount),
      );
      if (index >= 0) inTarget.splice(index, 1);
      return index >= 0;
    };

    const inForce: { rule: RecurringExpenseRuleRow; day: number }[] = [];
    for (const rule of rules) {
      const isTarget = targetYearIds.has(rule.budget_year_id);
      if (!isTarget && (rule.budget_year_id !== source.id || rule.end_year !== null)) continue;

      const series = await readExpenseRowsByRuleId(rule.id);
      if (series.length === 0) continue;
      if (isTarget) {
        inTarget.push(rule);
        continue;
      }
      inForce.push({
        rule,
        day: Math.max(...series.map((expense) => Number(expense.date?.slice(8) ?? 1))),
      });
    }
    const recurring = inForce
      .filter(({ rule }) => !takeFromTarget(rule, true))
      .filter(({ rule }) => !takeFromTarget(rule, false))
      .map(({ rule, day }): RecurringExpenseTemplate => ({
        group: rule.group,
        categoryId: rule.category_id,
        amount: rule.amount,
        description: rule.description,
        day,
      }));

    return { source: toBudgetYear(source), monthlyIncome: latest.monthly_income, recurring };
  },

  async fundBudgetYear(input: FundBudgetYearInput): Promise<void> {
    const existing = await indexedDbBudgetRepository.getBudgetYearByYear(input.year);
    const [years, months, allocations] = await Promise.all([
      readAllBudgetYears(),
      readAllBudgetMonths(),
      readAllBudgetAllocations(),
    ]);

    const now = getCurrentTimestamp();
    const funding = { monthly_income: input.monthlyIncome, updated_at: now };
    const yearRow: BudgetYearRow = {
      ...(years.find((row) => row.id === existing?.id) ?? buildYearRow(input, now)),
      ...funding,
    };
    const monthRows = Array.from({ length: 12 }, (_, index): BudgetMonthRow => ({
      ...(months.find((row) => row.budget_year_id === yearRow.id && row.month === index + 1) ??
        buildMonthRow(yearRow, index + 1, now)),
      ...funding,
    }));
    const series = input.recurring.map((template) =>
      buildRecurringSeries(template, monthRows[0]!, monthRows, now),
    );
    const allocatedByGroup = allocateBudget(input.monthlyIncome, parseBudgetSplit(yearRow.split));
    const addedByGroup = { needs: 0, wants: 0, savings: 0 };
    for (const { group, amount } of input.recurring) addedByGroup[group] += amount;

    const db = await getIndexedDb();
    const tx = db.transaction(
      [
        indexedDbStores.budgetYears,
        indexedDbStores.budgetMonths,
        indexedDbStores.budgetAllocations,
        indexedDbStores.budgetExpenses,
        indexedDbStores.recurringExpenseRules,
      ],
      'readwrite',
    );
    const monthsStore = tx.objectStore(indexedDbStores.budgetMonths);
    const allocationsStore = tx.objectStore(indexedDbStores.budgetAllocations);
    const expensesStore = tx.objectStore(indexedDbStores.budgetExpenses);
    const rulesStore = tx.objectStore(indexedDbStores.recurringExpenseRules);
    tx.objectStore(indexedDbStores.budgetYears).put(yearRow);

    for (const month of monthRows) {
      monthsStore.put(month);
      for (const group of GROUP_ORDER) {
        const current =
          allocations.find((row) => row.budget_month_id === month.id && row.group === group) ??
          buildAllocationRow(month.id, group, 0, now);
        allocationsStore.put({
          ...current,
          allocated: allocatedByGroup[group],
          spent: current.spent + addedByGroup[group],
          updated_at: now,
        });
      }
    }
    for (const { rule, expenses } of series) {
      rulesStore.put(rule);
      for (const expense of expenses) expensesStore.put(expense);
    }

    await transactionDone(tx);
  },

  async exportDatabase(): Promise<BudgetDatabaseSnapshot> {
    await initIndexedDb();

    const [
      budgetYears,
      budgetMonths,
      budgetAllocations,
      budgetExpenses,
      recurringExpenseRules,
      incomes,
      expenseCategories,
    ] = await Promise.all([
      readAllBudgetYears(),
      readAllBudgetMonths(),
      readAllBudgetAllocations(),
      readAllBudgetExpenses(),
      readAllRecurringExpenseRules(),
      readAllOneOffIncomes(),
      readAllCategoryRows(),
    ]);

    return createBudgetDatabaseSnapshot(
      {
        budget_years: budgetYears,
        budget_months: budgetMonths,
        budget_allocations: budgetAllocations,
        budget_expenses: budgetExpenses,
        recurring_expense_rules: recurringExpenseRules,
        expense_categories: expenseCategories,
        one_off_incomes: incomes,
      },
      APP_VERSION,
    );
  },

  async importDatabase(snapshot: unknown): Promise<void> {
    await initIndexedDb();
    assertValidBudgetDatabaseSnapshot(snapshot);
    await replaceAllData(snapshot.data);
  },
};
