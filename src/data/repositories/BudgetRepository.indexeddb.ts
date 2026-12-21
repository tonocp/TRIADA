import {
  getIndexedDb,
  indexedDbIndexes,
  indexedDbStores,
  initDatabase as initIndexedDb,
} from '@/data/database/indexeddb';
import { generateUUID, getCurrentTimestamp } from '@/data/database/utils';
import type {
  BudgetAllocation,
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
  EndRecurringSeriesInput,
  Expense,
  FindRecurringOccurrenceInput,
  OneOffIncome,
  PeriodicExpense,
  RecurringExpenseTemplate,
  SaveOneOffIncomeInput,
  UpdateExpenseInput,
  UpdateMonthlyIncomeFromMonthInput,
} from '@/domain/entities';
import {
  allocateBudget,
  compareGroups,
  DEFAULT_CATEGORIES,
  DEFAULT_CATEGORIES_BY_GROUP,
  DEFAULT_GROUP_SPLIT,
  GROUP_ORDER,
  isBudgetSplit,
  isDefaultCategoryId,
  isRepeatInterval,
  isValidCategoryForGroup,
  isValidOneOffIncomeFields,
  occurrenceAt,
  occursIn,
  oneOffIncomeShares,
  parseBudgetSplit,
  periodOfDate,
  recurringToCopy,
  type Cadence,
  type GroupType,
} from '@/domain/entities';
import type { SupportedCurrency } from '@/shared/composables/useCurrency';
import { comparePeriods, currentPeriod, dateInPeriod, type Period } from '@/shared/utils/period';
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
  continued?: true;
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
  split?: BudgetSplit;
  income_change?: true;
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

type RecurringTerms = Pick<ExpenseRow, 'group' | 'category_id' | 'amount' | 'description'>;
type RecurringRevision = Period & RecurringTerms;

interface RecurringExpenseRuleRow extends RecurringTerms {
  id: string;
  budget_year_id: string;
  start_year: number;
  start_month: number;
  end_year: number | null;
  end_month: number | null;
  day?: number;
  interval_months?: number;
  revisions?: RecurringRevision[];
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

function replanMonth(
  store: IDBObjectStore,
  month: BudgetMonthRow,
  allocations: BudgetAllocationRow[],
  split: BudgetSplit,
  now: string,
): void {
  const allocated = allocateBudget(month.monthly_income, split);
  for (const allocation of allocations) {
    store.put({ ...allocation, allocated: allocated[allocation.group], updated_at: now });
  }
}

function reviseRule(
  rule: RecurringExpenseRuleRow,
  start: Period,
  terms: RecurringTerms,
  now: string,
): RecurringExpenseRuleRow {
  const { group, category_id, amount, description, start_year: year, start_month: month } = rule;
  const previous = rule.revisions ?? [{ year, month, group, category_id, amount, description }];
  return {
    ...rule,
    ...terms,
    updated_at: now,
    revisions: [
      ...previous.filter((revision) => comparePeriods(revision, start) < 0),
      { ...terms, year: start.year, month: start.month },
    ],
  };
}

function recurringTermsAt(rule: RecurringExpenseRuleRow, period: Period): RecurringTerms {
  return (
    rule.revisions?.reduce<RecurringTerms>(
      (terms, revision) => (comparePeriods(revision, period) <= 0 ? revision : terms),
      rule,
    ) ?? rule
  );
}

function cadenceOf(rule: RecurringExpenseRuleRow): Cadence {
  return {
    start: { year: rule.start_year, month: rule.start_month },
    intervalMonths: rule.interval_months ?? 1,
  };
}

function independentYearsOf(years: BudgetYearRow[], months: BudgetMonthRow[]): BudgetYearRow[] {
  const withIncome = new Set(
    months.filter((month) => month.monthly_income > 0).map((month) => month.budget_year_id),
  );
  return years.filter(({ id, continued }) => !continued && withIncome.has(id));
}

function hasEndedBy(rule: RecurringExpenseRuleRow, period: Period): boolean {
  if (rule.end_year === null) return false;
  return comparePeriods(period, { year: rule.end_year, month: rule.end_month ?? 0 }) > 0;
}

const planStores = [
  indexedDbStores.budgetYears,
  indexedDbStores.budgetMonths,
  indexedDbStores.budgetAllocations,
];

async function writePlan<T>(
  extraStores: string[],
  work: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await getIndexedDb();
  const tx = db.transaction([...planStores, ...extraStores], 'readwrite');
  const [, result] = await Promise.all([transactionDone(tx), work(tx)]);
  return result;
}

async function readPlan(tx: IDBTransaction) {
  const yearsStore = tx.objectStore(indexedDbStores.budgetYears);
  const monthsStore = tx.objectStore(indexedDbStores.budgetMonths);
  const allocationsStore = tx.objectStore(indexedDbStores.budgetAllocations);
  const [years, months] = await Promise.all([
    requestToPromise<BudgetYearRow[]>(yearsStore.getAll()),
    requestToPromise<BudgetMonthRow[]>(monthsStore.getAll()),
  ]);
  return { yearsStore, monthsStore, allocationsStore, years, months };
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

async function readExpenseRowsByRuleId(...ruleIds: string[]): Promise<ExpenseRow[]> {
  const db = await getIndexedDb();
  const tx = db.transaction(indexedDbStores.budgetExpenses, 'readonly');
  const index = tx
    .objectStore(indexedDbStores.budgetExpenses)
    .index(indexedDbIndexes.expensesByRule);
  const rows = await Promise.all(
    ruleIds.map(
      (ruleId) => requestToPromise(index.getAll(IDBKeyRange.only(ruleId))) as Promise<ExpenseRow[]>,
    ),
  );
  await transactionDone(tx);
  return rows.flat();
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
    ...(isBudgetSplit(row.split) ? { split: row.split } : {}),
    allocations,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapExpenseRow(row: ExpenseRow, rules: RecurringExpenseRuleRow[]): Expense {
  return {
    id: row.id,
    budgetMonthId: row.budget_month_id,
    group: row.group,
    categoryId: row.category_id,
    amount: row.amount,
    description: row.description,
    date: row.date,
    recurringRuleId: row.recurring_rule_id ?? null,
    repeatMonths: rules.find(({ id }) => id === row.recurring_rule_id)?.interval_months,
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

function endRuleBefore(
  rule: RecurringExpenseRuleRow,
  { year, month }: { year: number; month: number },
): RecurringExpenseRuleRow {
  const end = getPreviousMonth(year, month);
  return {
    ...rule,
    end_year: end.year,
    end_month: end.month,
    updated_at: getCurrentTimestamp(),
  };
}

async function toExpenses(rows: ExpenseRow[]): Promise<Expense[]> {
  const rules = rows.some(({ recurring_rule_id }) => recurring_rule_id)
    ? await readAllRecurringExpenseRules()
    : [];
  return rows.map((row) => mapExpenseRow(row, rules));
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
  template: Omit<RecurringExpenseTemplate, 'day' | 'cadence'> & {
    day?: number;
    repeatMonths?: number;
  },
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

  const rule: RecurringExpenseRuleRow = {
    ...fields,
    id: ruleId,
    budget_year_id: start.budget_year_id,
    start_year: start.year,
    start_month: start.month,
    end_year: null,
    end_month: null,
    day: day ?? 0,
  };
  if (template.repeatMonths) rule.interval_months = template.repeatMonths;

  const cadence = cadenceOf(rule);
  return {
    rule,
    expenses: months
      .filter((month) => occursIn(cadence, month))
      .map((month) => ({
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
    months.filter((month) => start && comparePeriods(month, start) >= 0).map((month) => month.id),
  );

  return {
    start,
    rule,
    following: expenses.filter((item) => followingMonthIds.has(item.budget_month_id)),
  };
}

async function saveExpenses(
  changes: { before?: ExpenseRow; after?: ExpenseRow }[],
  rule: RecurringExpenseRuleRow | null = null,
): Promise<void> {
  const deltas = new Map<string, Record<GroupType, number>>();
  const addDelta = (expense: ExpenseRow, sign: 1 | -1): void => {
    const month = deltas.get(expense.budget_month_id) ?? { needs: 0, wants: 0, savings: 0 };
    month[expense.group] += sign * expense.amount;
    deltas.set(expense.budget_month_id, month);
  };
  for (const { before, after } of changes) {
    if (before) addDelta(before, -1);
    if (after) addDelta(after, 1);
  }

  const now = getCurrentTimestamp();
  const db = await getIndexedDb();
  const tx = db.transaction(
    [
      indexedDbStores.budgetAllocations,
      indexedDbStores.budgetExpenses,
      indexedDbStores.recurringExpenseRules,
    ],
    'readwrite',
  );
  const allocationsStore = tx.objectStore(indexedDbStores.budgetAllocations);
  const expensesStore = tx.objectStore(indexedDbStores.budgetExpenses);
  const allocationsByMonth = allocationsStore.index(indexedDbIndexes.allocationsByMonth);

  const allocations: BudgetAllocationRow[] = [];
  for (const [budgetMonthId, byGroup] of deltas) {
    const rows = (await requestToPromise(
      allocationsByMonth.getAll(budgetMonthId),
    )) as BudgetAllocationRow[];
    for (const group of GROUP_ORDER) {
      if (byGroup[group] === 0) continue;
      const row = rows.find((item) => item.group === group);
      if (!row) {
        throw new Error(`Allocation not found for month ${budgetMonthId} and group ${group}`);
      }
      allocations.push({ ...row, spent: row.spent + byGroup[group], updated_at: now });
    }
  }

  for (const row of allocations) allocationsStore.put(row);
  if (rule) tx.objectStore(indexedDbStores.recurringExpenseRules).put(rule);
  for (const { before, after } of changes) {
    if (after) expensesStore.put(after);
    else if (before) expensesStore.delete(before.id);
  }

  await transactionDone(tx);
}

export const indexedDbBudgetRepository: BudgetRepository = {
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

  async ensureBudgetYear(year: number): Promise<BudgetYear | null> {
    await initIndexedDb();
    return writePlan(
      [indexedDbStores.recurringExpenseRules, indexedDbStores.budgetExpenses],
      async (tx) => {
        const { yearsStore, monthsStore, allocationsStore, years, months } = await readPlan(tx);
        const candidates = years
          .filter((row) => row.year === year)
          .sort((left, right) => toTimestamp(right.created_at) - toTimestamp(left.created_at));
        const existing =
          candidates.find(({ id }) => months.some((month) => month.budget_year_id === id)) ??
          candidates[0];
        const currentMonths = months.filter((month) => month.budget_year_id === existing?.id);
        if (
          existing &&
          (existing.continued || currentMonths.some((month) => month.monthly_income > 0))
        ) {
          return toBudgetYear(existing);
        }

        const prior = months
          .filter((month) => month.year < year && month.monthly_income > 0)
          .sort((left, right) => comparePeriods(right, left));
        const latest = prior[0];
        const source = years.find((row) => row.id === latest?.budget_year_id);
        if (!source || !latest) {
          return existing && currentMonths.length ? toBudgetYear(existing) : null;
        }

        const rulesStore = tx.objectStore(indexedDbStores.recurringExpenseRules);
        const expensesStore = tx.objectStore(indexedDbStores.budgetExpenses);
        const [rules, allocations] = await Promise.all([
          requestToPromise<RecurringExpenseRuleRow[]>(rulesStore.getAll()),
          requestToPromise<BudgetAllocationRow[]>(allocationsStore.getAll()),
        ]);
        const expensesByRule = expensesStore.index(indexedDbIndexes.expensesByRule);
        const legacyDays = new Map(
          await Promise.all(
            rules
              .filter((rule) => rule.day === undefined)
              .map(async (rule) => {
                const series = await requestToPromise<ExpenseRow[]>(expensesByRule.getAll(rule.id));
                const day = series.reduce(
                  (maxDay, expense) => Math.max(maxDay, Number(expense.date?.slice(8) ?? 0)),
                  0,
                );
                return [rule.id, day] as const;
              }),
          ),
        );
        const allocationsBySlot = new Map(
          allocations.map((record) => [`${record.budget_month_id}|${record.group}`, record]),
        );
        const latestIndependentYear = independentYearsOf(years, prior).reduce(
          (last, row) => Math.max(last, row.year),
          0,
        );
        const toTemplate = (rule: RecurringExpenseRuleRow) => {
          const terms = recurringTermsAt(rule, { year, month: 1 });
          return {
            rule,
            group: terms.group,
            categoryId: terms.category_id,
            amount: terms.amount,
            description: terms.description,
            day: rule.day ?? legacyDays.get(rule.id) ?? 0,
            cadence: cadenceOf(rule),
          };
        };
        const incoming = rules
          .filter(
            (rule) =>
              rule.start_year >= latestIndependentYear &&
              rule.start_year < year &&
              (rule.end_year === null || rule.end_year >= year),
          )
          .map(toTemplate);
        const recurring = recurringToCopy(
          incoming,
          rules.filter((rule) => rule.budget_year_id === existing?.id).map(toTemplate),
        );
        for (const template of incoming) {
          if (!recurring.includes(template)) {
            rulesStore.put(endRuleBefore(template.rule, { year, month: 1 }));
          }
        }
        const now = getCurrentTimestamp();
        const split = parseBudgetSplit(source.split);
        const plan = {
          year,
          monthlyIncome: latest.monthly_income,
          currency: source.currency,
          split,
        };
        const row: BudgetYearRow = {
          ...(existing ?? buildYearRow(plan, now)),
          split,
          monthly_income: plan.monthlyIncome,
          continued: true,
          updated_at: now,
        };
        yearsStore.put(row);

        for (let month = 1; month <= 12; month++) {
          const current = currentMonths.find((candidate) => candidate.month === month);
          const updated = {
            ...(current ?? buildMonthRow(row, month, now)),
            monthly_income: plan.monthlyIncome,
            updated_at: now,
          };
          monthsStore.put(updated);
          const allocated = allocateBudget(updated.monthly_income, updated.split ?? split);
          const spent = { needs: 0, wants: 0, savings: 0 };
          for (const { rule, day, cadence } of recurring) {
            if (hasEndedBy(rule, updated) || !occursIn(cadence, updated)) continue;
            const { group, category_id, amount, description } = recurringTermsAt(rule, updated);
            const expense: ExpenseRow = {
              id: generateUUID(),
              budget_month_id: updated.id,
              group,
              category_id,
              amount,
              description,
              recurring_rule_id: rule.id,
              date: day ? dateInPeriod(updated, day) : undefined,
              created_at: now,
              updated_at: now,
            };
            expensesStore.put(expense);
            spent[group] += amount;
          }
          for (const group of GROUP_ORDER) {
            const allocation =
              allocationsBySlot.get(`${updated.id}|${group}`) ??
              buildAllocationRow(updated.id, group, 0, now);
            allocationsStore.put({
              ...allocation,
              allocated: allocated[group],
              spent: allocation.spent + spent[group],
              updated_at: now,
            });
          }
        }
        return toBudgetYear(row);
      },
    );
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
    const split = input.split ?? existing?.split ?? month.split ?? year.split;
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

    const repeatMonths = input.repeatMonths === 1 ? undefined : input.repeatMonths;
    if (repeatMonths !== undefined && !isRepeatInterval(repeatMonths)) {
      throw new Error(`Invalid repeat interval: ${repeatMonths}`);
    }

    if (!input.isRecurring && input.repeatMonths === undefined) {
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

      await saveExpenses([{ after: row }]);
      return mapExpenseRow(row, []);
    }

    const [allMonths, allYears] = await Promise.all([readAllBudgetMonths(), readAllBudgetYears()]);
    const targetMonth = allMonths.find((month) => month.id === input.budgetMonthId);
    if (!targetMonth) {
      throw new Error(`Budget month not found with id ${input.budgetMonthId}`);
    }

    const monthYearIds = new Set(allMonths.map((month) => month.budget_year_id));
    const nextIndependentYear = allYears
      .filter(
        (year) => year.year > targetMonth.year && !year.continued && monthYearIds.has(year.id),
      )
      .reduce((first, year) => Math.min(first, year.year), Infinity);
    const futureMonths = allMonths
      .filter(
        (month) =>
          (month.budget_year_id === targetMonth.budget_year_id || month.year > targetMonth.year) &&
          month.year < nextIndependentYear &&
          comparePeriods(month, targetMonth) >= 0,
      )
      .sort(comparePeriods);

    const { rule, expenses } = buildRecurringSeries(
      {
        group: input.group,
        categoryId,
        amount: input.amount,
        description: input.description,
        day: input.date ? Number(input.date.slice(8)) : undefined,
        repeatMonths,
      },
      targetMonth,
      futureMonths,
      now,
    );
    await saveExpenses(
      expenses.map((after) => ({ after })),
      rule,
    );

    return mapExpenseRow(expenses[0]!, [rule]);
  },

  async getExpensesByMonthAndGroup(budgetMonthId: string, group: GroupType): Promise<Expense[]> {
    await initIndexedDb();

    const rows = await readExpenseRowsByMonthAndGroup(budgetMonthId, group);

    return (await toExpenses(rows)).sort(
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

    return toExpenses(rows.filter((row) => monthIds.has(row.budget_month_id)));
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
      const { start, rule, following } = await loadSeriesFrom(existing, existing.recurring_rule_id);
      await saveExpenses(
        following.map((before) => ({ before, after: { ...before, ...changes } })),
        rule && start ? reviseRule(rule, start, changes, now) : null,
      );

      return mapExpenseRow({ ...existing, ...changes }, rule ? [rule] : []);
    }

    const updatedRow: ExpenseRow = { ...existing, ...changes, recurring_rule_id: null };
    await saveExpenses([{ before: existing, after: updatedRow }]);

    return mapExpenseRow(updatedRow, []);
  },

  async deleteExpense(input: DeleteExpenseInput): Promise<void> {
    await initIndexedDb();

    const existing = await findExpenseRowById(input.expenseId);

    if (!existing) {
      throw new Error(`Expense not found with id ${input.expenseId}`);
    }

    if (existing.recurring_rule_id && input.applyToFuture !== false) {
      const { start, rule, following } = await loadSeriesFrom(existing, existing.recurring_rule_id);
      await saveExpenses(
        following.map((before) => ({ before })),
        rule && start && endRuleBefore(rule, start),
      );

      return;
    }

    await saveExpenses([{ before: existing }]);
  },

  async findRecurringOccurrence(input: FindRecurringOccurrenceInput): Promise<Expense | null> {
    await initIndexedDb();

    const [months, series, rule] = await Promise.all([
      readAllBudgetMonths(),
      readExpenseRowsByRuleId(input.ruleId),
      findRecurringExpenseRuleById(input.ruleId),
    ]);
    const candidates = months
      .filter((month) =>
        input.onlyMonth ? comparePeriods(month, input) === 0 : comparePeriods(month, input) >= 0,
      )
      .sort(comparePeriods);
    for (const month of candidates) {
      const match = series.find((expense) => expense.budget_month_id === month.id);
      if (match) return mapExpenseRow(match, rule ? [rule] : []);
    }
    return null;
  },

  async endRecurringSeries(input: EndRecurringSeriesInput): Promise<boolean> {
    await initIndexedDb();

    const rule = await findRecurringExpenseRuleById(input.ruleId);
    if (!rule || rule.start_year > input.year || rule.end_year !== null) return false;

    const [months, expenses] = await Promise.all([
      readAllBudgetMonths(),
      readExpenseRowsByRuleId(input.ruleId),
    ]);
    const futureIds = new Set(
      months.filter((month) => comparePeriods(month, input) >= 0).map(({ id }) => id),
    );
    await saveExpenses(
      expenses
        .filter((expense) => futureIds.has(expense.budget_month_id))
        .map((before) => ({ before })),
      endRuleBefore(rule, input),
    );
    return true;
  },

  async getPeriodicExpenses(today: string): Promise<PeriodicExpense[]> {
    await initIndexedDb();

    const rules = (await readAllRecurringExpenseRules()).filter((rule) => rule.interval_months);
    if (rules.length === 0) return [];

    const [years, months, series] = await Promise.all([
      readAllBudgetYears(),
      readAllBudgetMonths(),
      readExpenseRowsByRuleId(...rules.map(({ id }) => id)),
    ]);
    const independentYears = independentYearsOf(years, months);
    const plannedYearIds = new Set(
      [...years.filter(({ continued }) => continued), ...independentYears].map(({ id }) => id),
    );
    const plannedPeriods = new Set(
      months
        .filter((month) => plannedYearIds.has(month.budget_year_id))
        .map(({ year, month }) => `${year}-${month}`),
    );
    const monthsById = new Map(months.map((month) => [month.id, month]));
    const paidPeriods = new Set(
      series.map(({ recurring_rule_id, budget_month_id }) => {
        const month = monthsById.get(budget_month_id);
        return `${recurring_rule_id}|${month?.year}-${month?.month}`;
      }),
    );

    const nextDateOf = (rule: RecurringExpenseRuleRow): string | null => {
      const cadence = cadenceOf(rule);
      const limit = independentYears
        .filter(({ year }) => year > rule.start_year)
        .reduce((first, { year }) => Math.min(first, year), Infinity);
      for (let index = 0; ; index++) {
        const period = occurrenceAt(cadence, index);
        if (period.year >= limit || hasEndedBy(rule, period)) return null;
        const date = dateInPeriod(period, rule.day || 1);
        const key = `${period.year}-${period.month}`;
        const wasRemoved = plannedPeriods.has(key) && !paidPeriods.has(`${rule.id}|${key}`);
        if (date >= today && !wasRemoved) return date;
      }
    };

    return rules
      .flatMap((rule) => {
        const { id, interval_months: intervalMonths } = rule;
        const nextDate = nextDateOf(rule);
        if (!intervalMonths || !nextDate) return [];
        const terms = recurringTermsAt(rule, periodOfDate(nextDate));
        return [
          {
            id,
            group: terms.group,
            categoryId: terms.category_id,
            amount: terms.amount,
            description: terms.description,
            intervalMonths,
            nextDate,
          },
        ];
      })
      .sort((left, right) => left.nextDate.localeCompare(right.nextDate));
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

    const usesCategory = ({ group, category_id }: RecurringTerms): boolean =>
      group === input.group && category_id === input.categoryId;
    for (const rule of allRules) {
      if (!usesCategory(rule) && !rule.revisions?.some(usesCategory)) continue;
      rulesStore.put({
        ...rule,
        category_id: usesCategory(rule) ? input.replacementCategoryId : rule.category_id,
        revisions: rule.revisions?.map((terms) =>
          usesCategory(terms) ? { ...terms, category_id: input.replacementCategoryId } : terms,
        ),
        updated_at: now,
      });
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
    await writePlan([], async (tx) => {
      const { years, months, monthsStore, allocationsStore } = await readPlan(tx);
      const source = years.find((year) => year.id === input.budgetYearId);
      if (!source) return;
      const now = getCurrentTimestamp();
      const start = { year: source.year, month: input.fromMonth };
      const future = months
        .filter((month) => comparePeriods(month, start) >= 0)
        .sort(comparePeriods);
      const yearsById = new Map(years.map((year) => [year.id, year]));
      const targets: { month: BudgetMonthRow; year: BudgetYearRow }[] = [];
      for (const month of future) {
        const year = yearsById.get(month.budget_year_id);
        if (month.year === source.year && month.budget_year_id !== source.id) continue;
        if (!year || (year.id !== source.id && !year.continued)) break;
        if (comparePeriods(month, start) !== 0 && month.income_change) break;
        targets.push({ month, year });
      }
      const index = allocationsStore.index(indexedDbIndexes.allocationsByMonth);
      const allocations = await Promise.all(
        targets.map(({ month }) => requestToPromise<BudgetAllocationRow[]>(index.getAll(month.id))),
      );
      for (const [i, { month, year }] of targets.entries()) {
        const updated: BudgetMonthRow = {
          ...month,
          monthly_income: input.monthlyIncome,
          updated_at: now,
        };
        if (comparePeriods(month, start) === 0) updated.income_change = true;
        replanMonth(
          allocationsStore,
          updated,
          allocations[i]!,
          month.split ?? parseBudgetSplit(year.split),
          now,
        );
        monthsStore.put(updated);
      }
    });
  },

  async updateBudgetSplitFromCurrentMonth(value: BudgetSplit): Promise<void> {
    const start = currentPeriod();
    await indexedDbBudgetRepository.ensureBudgetYear(start.year);
    const split = parseBudgetSplit(value);
    const now = getCurrentTimestamp();
    await writePlan([], async (tx) => {
      const { years, months, yearsStore, monthsStore, allocationsStore } = await readPlan(tx);
      const index = allocationsStore.index(indexedDbIndexes.allocationsByMonth);
      const targets = years.filter((year) => year.year >= start.year);
      const previous = new Map(targets.map((year) => [year.id, parseBudgetSplit(year.split)]));
      const upcoming = months.filter(
        (month) => previous.has(month.budget_year_id) && comparePeriods(month, start) >= 0,
      );
      const allocations = await Promise.all(
        upcoming.map((month) => requestToPromise<BudgetAllocationRow[]>(index.getAll(month.id))),
      );
      for (const [i, month] of upcoming.entries()) {
        monthsStore.put({ ...month, split, updated_at: now });
        replanMonth(allocationsStore, month, allocations[i]!, split, now);
      }
      for (const month of months) {
        const before = previous.get(month.budget_year_id);
        if (before && comparePeriods(month, start) < 0 && !month.split) {
          monthsStore.put({ ...month, split: before });
        }
      }
      for (const year of targets) yearsStore.put({ ...year, split, updated_at: now });
    });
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

    await writePlan([], async (tx) => {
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
    });
    return { budgetYear, months };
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

  async clearDatabase(): Promise<void> {
    await initIndexedDb();
    await replaceAllData({
      budget_years: [],
      budget_months: [],
      budget_allocations: [],
      budget_expenses: [],
      recurring_expense_rules: [],
      expense_categories: [],
      one_off_incomes: [],
    });
  },
};
