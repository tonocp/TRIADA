<template>
  <div ref="swipeEl" class="page-container">
    <header class="page-header">
      <h1>{{ t('dashboard.monthSummaryTitle') }}</h1>
    </header>

    <section class="month-selector period-switcher" :aria-label="t('dashboard.monthSummaryTitle')">
      <Button icon="pi pi-chevron-left" severity="secondary" text @click="previousMonth" />
      <DatePicker
        :model-value="selectedPeriod"
        view="month"
        date-format="MM yy"
        :manual-input="false"
        update-model-type="date"
        class="month-picker period-label"
        @update:model-value="onPeriodChange"
      />
      <Button icon="pi pi-chevron-right" severity="secondary" text @click="nextMonth" />
    </section>

    <p v-if="monthLoaded && !budgetMonth" class="budget-empty">
      {{ t('dashboard.noBudgetForPeriod') }}
    </p>

    <div class="budget-summary" v-if="budgetMonth && budgetYear">
      <BudgetHero
        :label="t('dashboard.monthIncome')"
        :income="totalIncome"
        :buckets="allocations"
        :ring-caption="t('dashboard.registered')"
        :ring-value="formatCurrencyValue(totalSpent)"
        :ring-sub="ringSub"
        :salary="budgetMonth.monthlyIncome"
        :one-off="oneOffSummary"
        show-allocated
        @edit-income="openEditMonthlyIncome"
        @edit-one-off="incomePanel?.openList()"
      />
    </div>
    <OneOffIncomePanel
      ref="incomePanel"
      :month="budgetMonth"
      :budget-year="budgetYear"
      :period="activePeriod"
      :month-label="sheetMonthLabel"
      @changed="refreshMonthData"
    />

    <div v-if="budgetMonth" class="groups-section">
      <GroupDisplay
        v-for="allocation in allocations"
        :key="allocation.group"
        :group="allocation.group"
        :allocated="allocation.allocated"
        :spent="allocation.spent"
        :interactive="true"
        @select="openExpenseHistory"
      />
    </div>

    <ExpenseSheet
      v-model:visible="showExpenseSheet"
      mode="add"
      :categories-by-group="categoriesByGroup"
      :category-label="categoryLabel"
      :month-label="sheetMonthLabel"
      :period="activePeriod"
      :busy="savingExpense"
      @submit="handleExpenseSubmit"
      @manage-categories="openManageCategories"
    />

    <Dialog
      v-model:visible="showManageCategories"
      modal
      :header="t('dashboard.manageCategories')"
      :style="{ width: '90vw' }"
    >
      <div class="expense-form">
        <div class="form-group">
          <label>{{ t('dashboard.group') }}</label>
          <div class="category-options" role="radiogroup" :aria-label="t('dashboard.group')">
            <label
              v-for="cat in groups"
              :key="`manage-${cat}`"
              class="category-option"
              :class="{ 'category-option--selected': managingGroup === cat }"
            >
              <RadioButton
                v-model="managingGroup"
                name="manage-group"
                :input-id="`manage-group-${cat}`"
                :value="cat"
              />
              <span>{{ t(`groups.${cat}`) }}</span>
            </label>
          </div>
        </div>
        <div class="form-group">
          <label>{{ t('dashboard.newCategory') }}</label>
          <div class="category-form-row">
            <Input
              v-model="newCategoryName"
              id="new-category-name"
              data-testid="new-category-name-input"
              :placeholder="t('dashboard.newCategoryPlaceholder')"
              input-class="w-full"
            />
            <Button
              id="add-category"
              data-testid="add-category-submit"
              :label="t('common.add')"
              icon="pi pi-plus"
              :disabled="!canCreateCategory"
              @click="addCategory"
            />
          </div>
        </div>
        <div class="form-group">
          <label>{{ t('dashboard.activeCategories') }}</label>
          <div class="category-options">
            <div
              v-for="category in activeCategoriesByManagingGroup"
              :key="`active-${category.id}`"
              class="category-row"
              :data-testid="`category-row-${category.id}`"
            >
              <span>{{ categoryLabel(category) }}</span>
              <div class="category-row-actions">
                <Button
                  v-if="!category.isDefault"
                  :data-testid="`edit-category-${category.id}`"
                  :label="t('dashboard.editCategory')"
                  severity="secondary"
                  text
                  size="small"
                  @click="openCategoryEdit(category)"
                />
                <Button
                  :data-testid="`delete-category-${category.id}`"
                  :label="t('dashboard.deleteCategory')"
                  icon="pi pi-trash"
                  severity="danger"
                  text
                  size="small"
                  :disabled="activeCategoriesByManagingGroup.length <= 1"
                  @click="askCategoryDelete(category)"
                />
              </div>
            </div>
          </div>
          <small class="help-text">{{ t('dashboard.deleteCategoryHelp') }}</small>
        </div>
      </div>
      <template #footer>
        <Button
          :label="t('common.close')"
          severity="secondary"
          @click="showManageCategories = false"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="showEditCategoryDialog"
      modal
      :header="t('dashboard.editCategory')"
      :style="{ width: '90vw' }"
    >
      <div class="expense-form">
        <div class="form-group">
          <label>{{ t('dashboard.categoryName') }}</label>
          <Input
            v-model="editCategoryName"
            id="edit-category-name"
            :placeholder="t('dashboard.newCategoryPlaceholder')"
            input-class="w-full"
          />
        </div>
      </div>
      <template #footer>
        <Button :label="t('common.cancel')" severity="secondary" @click="closeCategoryEditDialog" />
        <Button
          id="save-category-name"
          :label="t('common.save')"
          :disabled="!canSaveCategoryName"
          @click="saveCategoryName"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="showDeleteCategoryConfirm"
      modal
      :header="t('dashboard.deleteCategory')"
      :style="{ width: '90vw' }"
    >
      <p>{{ t('dashboard.reassignCategoryPrompt') }}</p>
      <div class="form-group">
        <label>{{ t('dashboard.replacementCategory') }}</label>
        <div
          class="category-options"
          role="radiogroup"
          :aria-label="t('dashboard.replacementCategory')"
        >
          <label
            v-for="category in replacementCategories"
            :key="`replacement-${category.id}`"
            class="category-option"
            :class="{ 'category-option--selected': replacementCategoryId === category.id }"
          >
            <RadioButton
              v-model="replacementCategoryId"
              name="replacement-category"
              :input-id="`replacement-category-${category.id}`"
              :value="category.id"
            />
            <span>{{ categoryLabel(category) }}</span>
          </label>
        </div>
      </div>
      <template #footer>
        <Button
          :label="t('common.cancel')"
          severity="secondary"
          @click="showDeleteCategoryConfirm = false"
        />
        <Button
          id="confirm-category-delete"
          :label="t('dashboard.deleteCategory')"
          icon="pi pi-trash"
          severity="danger"
          :disabled="!canConfirmCategoryDelete"
          @click="confirmCategoryDelete"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="showExpenseHistory"
      modal
      :header="expenseHistoryTitle"
      :style="{ width: 'min(90vw, 32rem)' }"
    >
      <div v-if="selectedGroupExpenses.length === 0" class="empty-state">
        <p>{{ t('dashboard.noExpensesForGroup') }}</p>
      </div>
      <MovementList
        v-else
        :items="historyItems"
        :edit-label="() => t('dashboard.editExpense')"
        :delete-label="() => t('dashboard.deleteExpense')"
        :test-ids="{ row: 'expense', edit: 'edit-expense', delete: 'delete-expense' }"
        @edit="expenseEditor?.edit($event, activePeriod)"
        @delete="expenseEditor?.remove($event, activePeriod)"
      />
    </Dialog>

    <ExpenseEditor
      ref="expenseEditor"
      scope="payment"
      :categories-by-group="categoriesByGroup"
      :category-label="categoryLabel"
      @changed="onExpenseChanged"
      @manage-categories="openManageCategories"
    />

    <TransactionSheet
      v-model:visible="showEditMonthlyIncome"
      v-model:amount="editMonthlyIncome"
      :title="t('dashboard.editMonthlyIncome')"
      :month-label="sheetMonthLabel"
      amount-id="monthly-income-edit-input"
      submit-id="monthly-income-submit"
      :submit-label="t('common.save')"
      :can-submit="isMonthlyIncomeValid"
      :busy="savingMonthlyIncome"
      @submit="saveMonthlyIncome"
    >
      <MonthField
        id="monthly-income-month"
        v-model="monthlyIncomePeriod"
        :label="t('transaction.effectiveDate')"
        :hint="t('transaction.fromMonthHint')"
      />
    </TransactionSheet>
  </div>
</template>

<script setup lang="ts">
import { initDatabase } from '@/data/database';
import {
  createCategory as createCategoryRecord,
  addExpense as createExpenseRecord,
  ensureBudgetForMovement,
  ensureBudgetYear,
  getActiveBudgetYear,
  getBudgetMonth,
  getCategoriesByGroup,
  getExpensesByMonthAndGroup,
  softDeleteCategoryAndReassign,
  updateCategoryName as updateCategoryNameRecord,
  updateMonthlyIncomeFromMonth,
} from '@/data/repositories';
import {
  GROUP_ORDER,
  compareGroups,
  totalOneOffIncome,
  type BudgetAllocation,
  type BudgetMonth,
  type BudgetYear,
  type Category,
  type CategoryId,
  type Expense,
  type GroupType,
} from '@/domain/entities';
import { Input } from '@/shared/components/atoms';
import { BudgetHero, GroupDisplay, MovementList } from '@/shared/components/molecules';
import MonthField from '@/shared/components/molecules/MonthField.vue';
import type { MovementItem } from '@/shared/components/molecules/MovementList.vue';
import TransactionSheet from '@/shared/components/molecules/TransactionSheet.vue';
import { useCurrency } from '@/shared/composables/useCurrency';
import { getIntlLocale, getLocale } from '@/shared/i18n';
import { formatCalendarDate, monthLabel } from '@/shared/utils/calendarDate';
import { fromMinorUnits, isPositiveAmount, toMinorUnits } from '@/shared/utils/money';
import { dateInPeriod, type Period } from '@/shared/utils/period';
import { useSwipe } from '@vueuse/core';
import Button from 'primevue/button';
import DatePicker from 'primevue/datepicker';
import Dialog from 'primevue/dialog';
import RadioButton from 'primevue/radiobutton';
import { useToast } from 'primevue/usetoast';
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import ExpenseEditor from '../components/ExpenseEditor.vue';
import ExpenseSheet, { type ExpenseSheetSubmit } from '../components/ExpenseSheet.vue';
import OneOffIncomePanel from '../components/OneOffIncomePanel.vue';
import { categoryLabeller } from '../utils/categoryLabel';
import { repeatLabel } from '../utils/repeatLabel';
import { spendingPercent } from '../utils/yearSummary';

const route = useRoute();
const router = useRouter();
const toast = useToast();
const { t, te } = useI18n();
const { formatCurrency: formatCurrencyValue } = useCurrency();
const resolveCategoryLabel = categoryLabeller(t, te);

const budgetYear = ref<BudgetYear | null>(null);
const budgetMonth = ref<BudgetMonth | null>(null);
const incomePanel = useTemplateRef('incomePanel');
const expenseEditor = useTemplateRef('expenseEditor');
const activeYear = ref(new Date().getFullYear());
const activeMonth = ref(new Date().getMonth() + 1);
const activePeriod = computed(() => ({ year: activeYear.value, month: activeMonth.value }));
const selectedPeriod = ref<Date>(new Date(activeYear.value, activeMonth.value - 1, 1));

const swipeEl = ref<HTMLElement | null>(null);
const showExpenseSheet = ref(false);
const savingExpense = ref(false);
const showExpenseHistory = ref(false);
const showEditMonthlyIncome = ref(false);
const monthLoaded = ref(false);
let monthLoadId = 0;
const showManageCategories = ref(false);
const showDeleteCategoryConfirm = ref(false);
const showEditCategoryDialog = ref(false);
const selectedHistoryGroup = ref<GroupType | null>(null);
const selectedGroupExpenses = ref<Expense[]>([]);
const editMonthlyIncome = ref('');
const monthlyIncomePeriod = ref<Period>(activePeriod.value);
const savingMonthlyIncome = ref(false);
const managingGroup = ref<GroupType>('needs');
const categoryPendingDelete = ref<Category | null>(null);
const categoryPendingEdit = ref<Category | null>(null);
const replacementCategoryId = ref<CategoryId | ''>('');
const newCategoryName = ref('');
const editCategoryName = ref('');
const categoriesByGroup = ref<Record<GroupType, Category[]>>({
  needs: [],
  wants: [],
  savings: [],
});

const groups = GROUP_ORDER;

const sheetMonthLabel = computed(() => monthLabel(activePeriod.value));

const allocations = computed<BudgetAllocation[]>(() => {
  return [...(budgetMonth.value?.allocations ?? [])].sort((left, right) =>
    compareGroups(left.group, right.group),
  );
});

const totalSpent = computed(() =>
  allocations.value.reduce((total, allocation) => total + allocation.spent, 0),
);
const extraIncome = computed(() => totalOneOffIncome(budgetMonth.value?.oneOffIncomes));
const oneOffSummary = computed(() => {
  const count = budgetMonth.value?.oneOffIncomes?.length ?? 0;
  return count > 0 ? { count, total: extraIncome.value } : undefined;
});
const totalIncome = computed(() => (budgetMonth.value?.monthlyIncome ?? 0) + extraIncome.value);

const ringSub = computed(() => `${spendingPercent(totalSpent.value, totalIncome.value)}%`);

const activeCategoriesByManagingGroup = computed<Category[]>(() => {
  return categoriesByGroup.value[managingGroup.value].filter((category) => category.isActive);
});

const replacementCategories = computed<Category[]>(() => {
  if (!categoryPendingDelete.value) {
    return [];
  }

  return activeCategoriesByManagingGroup.value.filter(
    (category) => category.id !== categoryPendingDelete.value?.id,
  );
});

const isMonthlyIncomeValid = computed(() => isPositiveAmount(editMonthlyIncome.value));

const canConfirmCategoryDelete = computed(() => {
  return categoryPendingDelete.value !== null && replacementCategoryId.value !== '';
});

const canCreateCategory = computed(() => {
  return newCategoryName.value.trim().length >= 2;
});

const canSaveCategoryName = computed(() => {
  const trimmed = editCategoryName.value.trim();
  const currentName = categoryPendingEdit.value?.name?.trim() ?? '';
  return trimmed.length >= 2 && trimmed !== currentName;
});

const expenseHistoryTitle = computed(() =>
  t('dashboard.expenseHistoryTitle', {
    group: selectedHistoryGroup.value ? t(`groups.${selectedHistoryGroup.value}`) : '',
  }),
);

const historyItems = computed<MovementItem<Expense>[]>(() =>
  selectedGroupExpenses.value.map((expense) => {
    const category = expenseCategoryLabel(expense);
    const tags: MovementItem<Expense>['tags'] = [];
    if (expense.description) tags.push({ label: category, tone: 'category' });
    if (expense.recurringRuleId)
      tags.push({ label: repeatLabel(t, expense.repeatMonths ?? 1), tone: 'repeat' });
    return {
      id: expense.id,
      source: expense,
      title: expense.description || category,
      amount: expense.amount,
      detail: formatExpenseDate(expense),
      tags,
    };
  }),
);

function setActivePeriod(year: number, month: number): void {
  const normalizedYear = Number(year);
  const normalizedMonth = Number(month);

  if (!Number.isFinite(normalizedYear) || !Number.isFinite(normalizedMonth)) {
    return;
  }

  const clampedMonth = Math.min(12, Math.max(1, Math.trunc(normalizedMonth)));
  const normalizedDate = new Date(Math.trunc(normalizedYear), clampedMonth - 1, 1);

  activeYear.value = normalizedDate.getFullYear();
  activeMonth.value = normalizedDate.getMonth() + 1;
  selectedPeriod.value = new Date(activeYear.value, activeMonth.value - 1, 1);
}

function toInteger(value: unknown): number | null {
  if (typeof value !== 'string') {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function resolveInitialPeriod(defaultYear: number): { year: number; month: number } {
  const queryYear = toInteger(route.query.year);
  const queryMonth = toInteger(route.query.month);
  const year = queryYear ?? defaultYear;
  const month = queryMonth && queryMonth >= 1 && queryMonth <= 12 ? queryMonth : activeMonth.value;

  return { year, month };
}

function previousMonth(): void {
  shiftMonth(-1);
}

function nextMonth(): void {
  shiftMonth(1);
}

async function loadMonthData(): Promise<void> {
  const loadId = ++monthLoadId;
  monthLoaded.value = false;
  await resolveMonthData(loadId);
  if (loadId === monthLoadId) monthLoaded.value = true;
}

async function resolveMonthData(loadId: number): Promise<void> {
  const { year, month: selectedMonth } = activePeriod.value;
  const resolvedBudgetYear = await ensureBudgetYear(year);
  if (loadId !== monthLoadId) return;
  if (!resolvedBudgetYear) {
    budgetYear.value = null;
    budgetMonth.value = null;
    return;
  }

  const selectedMonthData = await getBudgetMonth(resolvedBudgetYear.id, selectedMonth);
  if (loadId !== monthLoadId) return;
  budgetYear.value = resolvedBudgetYear;
  if (selectedMonthData) {
    budgetMonth.value = selectedMonthData;
    return;
  }

  for (let month = 1; month <= 12; month++) {
    const monthData = await getBudgetMonth(resolvedBudgetYear.id, month);
    if (loadId !== monthLoadId) return;
    if (monthData) {
      setActivePeriod(resolvedBudgetYear.year, month);
      budgetMonth.value = monthData;
      return;
    }
  }

  budgetMonth.value = null;
}

function openEditMonthlyIncome(): void {
  if (!budgetMonth.value) {
    return;
  }

  editMonthlyIncome.value = fromMinorUnits(budgetMonth.value.monthlyIncome);
  monthlyIncomePeriod.value = activePeriod.value;
  showEditMonthlyIncome.value = true;
}

async function saveMonthlyIncome(): Promise<void> {
  if (savingMonthlyIncome.value || !isMonthlyIncomeValid.value) {
    return;
  }

  const amount = toMinorUnits(editMonthlyIncome.value);
  if (amount <= 0) {
    return;
  }

  const date = dateInPeriod(monthlyIncomePeriod.value, 1);
  savingMonthlyIncome.value = true;
  try {
    const target = await ensureBudgetForMovement(date, budgetYear.value);
    await updateMonthlyIncomeFromMonth({
      budgetYearId: target.budget.id,
      fromMonth: target.month.month,
      monthlyIncome: amount,
    });

    await refreshMonthData();
    showEditMonthlyIncome.value = false;

    toast.add({
      severity: 'success',
      summary: t('dashboard.monthlyIncomeUpdated'),
      detail: t('dashboard.monthlyIncomeUpdated'),
      life: 3000,
    });
  } catch (error) {
    console.error('Failed to update monthly income from month', {
      error,
      date,
    });
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('dashboard.monthlyIncomeUpdateError'),
      life: 3000,
    });
  } finally {
    savingMonthlyIncome.value = false;
  }
}

async function refreshMonthData(): Promise<void> {
  try {
    await loadMonthData();
  } catch (error) {
    console.error('Failed to load month data:', error);
  }
}

function navigateToPeriod(year: number, month: number): void {
  setActivePeriod(year, month);
  void refreshMonthData();
  void router.replace({
    query: { ...route.query, year: String(activeYear.value), month: String(activeMonth.value) },
  });
}

function shiftMonth(delta: number): void {
  const nextDate = new Date(activeYear.value, activeMonth.value - 1, 1);
  nextDate.setMonth(nextDate.getMonth() + delta);

  navigateToPeriod(nextDate.getFullYear(), nextDate.getMonth() + 1);
}

function toDate(value: unknown): Date | null {
  if (value && typeof value === 'object' && 'value' in value) {
    return toDate((value as { value: unknown }).value);
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  if (Array.isArray(value)) {
    const firstValid = value.find(
      (entry) => entry instanceof Date && !Number.isNaN(entry.getTime()),
    );
    return firstValid ?? null;
  }

  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}

function onPeriodChange(value: unknown): void {
  const parsedDate = toDate(value);
  if (!parsedDate) {
    console.error('Invalid period received from DatePicker', value);
    selectedPeriod.value = new Date(activeYear.value, activeMonth.value - 1, 1);
    return;
  }

  navigateToPeriod(parsedDate.getFullYear(), parsedDate.getMonth() + 1);
}

async function handleExpenseSubmit(payload: ExpenseSheetSubmit): Promise<void> {
  if (savingExpense.value) return;
  savingExpense.value = true;
  try {
    await addExpense(payload);
  } finally {
    savingExpense.value = false;
  }
}

async function onExpenseChanged(): Promise<void> {
  await Promise.all([
    refreshMonthData(),
    showExpenseHistory.value ? refreshExpenseHistory() : undefined,
  ]);
}

async function addExpense(payload: ExpenseSheetSubmit): Promise<void> {
  try {
    const target = await ensureBudgetForMovement(payload.date, budgetYear.value);
    await createExpenseRecord({
      budgetMonthId: target.month.id,
      group: payload.group,
      categoryId: payload.categoryId,
      amount: payload.amount,
      description: payload.description,
      date: payload.date,
      repeatMonths: payload.repeatMonths,
    });

    await refreshMonthData();
    if (showExpenseHistory.value && selectedHistoryGroup.value === payload.group) {
      await refreshExpenseHistory();
    }

    toast.add({
      severity: 'success',
      summary: t('dashboard.expenseAdded'),
      detail: t('dashboard.expenseAdded'),
      life: 3000,
    });

    showExpenseSheet.value = false;
  } catch (error) {
    console.error('Failed to add expense to allocation', {
      error,
      date: payload.date,
      group: payload.group,
      categoryId: payload.categoryId,
    });

    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('dashboard.expenseAddError'),
      life: 3000,
    });
  }
}

function formatExpenseDate(expense: Expense): string {
  if (expense.date) return formatCalendarDate(expense.date);
  const created = new Date(expense.createdAt);
  if (Number.isNaN(created.getTime())) return expense.createdAt;
  return new Intl.DateTimeFormat(getIntlLocale(getLocale()), { dateStyle: 'medium' }).format(
    created,
  );
}

async function openExpenseHistory(group: GroupType): Promise<void> {
  if (!budgetMonth.value) {
    return;
  }

  selectedHistoryGroup.value = group;

  try {
    await refreshExpenseHistory();
    showExpenseHistory.value = true;
  } catch (error) {
    console.error('Failed to load expenses for group', {
      error,
      budgetMonthId: budgetMonth.value.id,
      group,
    });

    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('dashboard.expenseHistoryError'),
      life: 3000,
    });
  }
}

async function refreshExpenseHistory(): Promise<void> {
  if (!budgetMonth.value || !selectedHistoryGroup.value) {
    selectedGroupExpenses.value = [];
    return;
  }

  selectedGroupExpenses.value = await getExpensesByMonthAndGroup(
    budgetMonth.value.id,
    selectedHistoryGroup.value,
  );
}

async function loadData(): Promise<void> {
  try {
    await initDatabase();

    const year = await getActiveBudgetYear();
    if (!year) {
      void router.replace({ name: 'setup' });
      return;
    }

    const initialPeriod = resolveInitialPeriod(year.year);
    setActivePeriod(initialPeriod.year, initialPeriod.month);
    await loadCategories();
    await refreshMonthData();
  } catch (error) {
    console.error('Failed to load data:', error);
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('setup.errorCreating'),
      life: 3000,
    });
  }
}

async function loadCategories(): Promise<void> {
  const [needs, wants, savings] = await Promise.all([
    getCategoriesByGroup('needs'),
    getCategoriesByGroup('wants'),
    getCategoriesByGroup('savings'),
  ]);

  categoriesByGroup.value = {
    needs,
    wants,
    savings,
  };
}

function openManageCategories(group: GroupType | '' = ''): void {
  managingGroup.value = group === '' ? 'needs' : group;
  newCategoryName.value = '';
  showManageCategories.value = true;
}

function categoryLabel(category: Category): string {
  return resolveCategoryLabel(category, category.id);
}

function expenseCategoryLabel(expense: Pick<Expense, 'group' | 'categoryId'>): string {
  const category = categoriesByGroup.value[expense.group].find(
    (item) => item.id === expense.categoryId,
  );
  return resolveCategoryLabel(category, expense.categoryId);
}

async function addCategory(): Promise<void> {
  const name = newCategoryName.value.trim();
  if (name.length < 2) {
    return;
  }

  try {
    await createCategoryRecord({
      group: managingGroup.value,
      name,
    });

    await loadCategories();
    newCategoryName.value = '';

    toast.add({
      severity: 'success',
      summary: t('dashboard.categoryCreated'),
      detail: t('dashboard.categoryCreated'),
      life: 3000,
    });
  } catch (error) {
    console.error('Failed to create category', {
      error,
      group: managingGroup.value,
      name,
    });
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('dashboard.categoryCreateError'),
      life: 3000,
    });
  }
}

function openCategoryEdit(category: Category): void {
  if (category.isDefault) {
    return;
  }

  categoryPendingEdit.value = category;
  editCategoryName.value = category.name ?? '';
  showEditCategoryDialog.value = true;
}

function closeCategoryEditDialog(): void {
  showEditCategoryDialog.value = false;
  categoryPendingEdit.value = null;
  editCategoryName.value = '';
}

async function saveCategoryName(): Promise<void> {
  if (!categoryPendingEdit.value || !canSaveCategoryName.value) {
    return;
  }

  const pendingCategory = categoryPendingEdit.value;
  const name = editCategoryName.value.trim();

  try {
    await updateCategoryNameRecord({
      group: pendingCategory.group,
      categoryId: pendingCategory.id,
      name,
    });

    await loadCategories();

    closeCategoryEditDialog();

    toast.add({
      severity: 'success',
      summary: t('dashboard.categoryUpdated'),
      detail: t('dashboard.categoryUpdated'),
      life: 3000,
    });
  } catch (error) {
    console.error('Failed to update category name', {
      error,
      categoryId: pendingCategory.id,
      group: pendingCategory.group,
      name,
    });
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('dashboard.categoryUpdateError'),
      life: 3000,
    });
  }
}

function askCategoryDelete(category: Category): void {
  categoryPendingDelete.value = category;
  const firstReplacement = activeCategoriesByManagingGroup.value.find(
    (item) => item.id !== category.id,
  );
  replacementCategoryId.value = firstReplacement?.id ?? '';
  showDeleteCategoryConfirm.value = true;
}

async function confirmCategoryDelete(): Promise<void> {
  if (!categoryPendingDelete.value || replacementCategoryId.value === '') {
    return;
  }

  const pendingCategory = categoryPendingDelete.value;

  try {
    await softDeleteCategoryAndReassign({
      group: managingGroup.value,
      categoryId: pendingCategory.id,
      replacementCategoryId: replacementCategoryId.value,
    });

    await loadCategories();
    await refreshMonthData();

    showDeleteCategoryConfirm.value = false;
    categoryPendingDelete.value = null;
    replacementCategoryId.value = '';

    toast.add({
      severity: 'success',
      summary: t('dashboard.categoryDeleted'),
      detail: t('dashboard.categoryDeleted'),
      life: 3000,
    });
  } catch (error) {
    console.error('Failed to soft delete category', {
      error,
      group: managingGroup.value,
      categoryId: pendingCategory.id,
    });
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('dashboard.categoryDeleteError'),
      life: 3000,
    });
  }
}

watch(showManageCategories, (isVisible) => {
  if (!isVisible) {
    newCategoryName.value = '';
  }
});

watch(showEditCategoryDialog, (isVisible) => {
  if (!isVisible) {
    categoryPendingEdit.value = null;
    editCategoryName.value = '';
  }
});

useSwipe(swipeEl, {
  threshold: 60,
  onSwipeEnd(_event, direction) {
    if (direction === 'left') {
      shiftMonth(1);
    } else if (direction === 'right') {
      shiftMonth(-1);
    }
  },
});

async function consumeAddIntent(): Promise<void> {
  const action = route.query.action;
  if (action !== 'add' && action !== 'add-income') {
    return;
  }

  const { action: _action, ...rest } = route.query;

  if (action === 'add-income') {
    await nextTick();
    if (route.query.action !== action || !incomePanel.value) return;
    incomePanel.value.openEditor();
  } else {
    showExpenseSheet.value = true;
  }

  void router.replace({ query: rest });
}

watch(
  () => route.query,
  () => {
    const { year, month } = resolveInitialPeriod(activeYear.value);
    if (year !== activeYear.value || month !== activeMonth.value) {
      setActivePeriod(year, month);
      void refreshMonthData().then(consumeAddIntent);
    } else {
      void consumeAddIntent();
    }
  },
);

onMounted(async () => {
  await loadData();
  await consumeAddIntent();
});
</script>

<style scoped>
.month-picker {
  min-width: 160px;
}

.month-picker :deep(.p-datepicker-input) {
  border: 0;
  background: transparent;
  box-shadow: none;
  color: inherit;
  font-weight: 700;
  text-align: center;
  cursor: pointer;
}

.empty-state {
  margin: 2rem 0;
  text-align: center;
  color: var(--t-ink-muted);
}

.budget-summary {
  margin-bottom: var(--t-space-block);
}

.expense-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-group label {
  font-weight: 600;
}

.category-form-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.category-options {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.category-option {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--p-input-border-color);
  background: var(--p-content-background);
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.category-option--selected {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 10%, var(--p-content-background));
}

.category-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem;
  border: 1px solid var(--p-input-border-color);
  border-radius: 8px;
}

.category-row-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.help-text {
  color: var(--p-text-muted-color);
  font-size: 0.875rem;
}
</style>
