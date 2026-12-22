<template>
  <div class="page-container">
    <header class="page-header">
      <h1>{{ t('dashboard.yearSummaryTitle') }}</h1>
    </header>

    <section class="year-switcher period-switcher" :aria-label="t('dashboard.yearSummaryTitle')">
      <Button
        id="year-summary-previous-year"
        icon="pi pi-chevron-left"
        severity="secondary"
        text
        @click="changeYear(-1)"
      />
      <span class="year-label period-label">{{ activeYear }}</span>
      <Button
        id="year-summary-next-year"
        icon="pi pi-chevron-right"
        severity="secondary"
        text
        @click="changeYear(1)"
      />
    </section>

    <AppBanner
      v-if="reminderDue"
      class="year-summary-backup"
      :message="t('dashboard.backupReminder')"
      :action-label="t('dashboard.backupExportNow')"
      dismissible
      :dismiss-label="t('dashboard.backupDismiss')"
      @action="router.push({ name: 'settings' })"
      @dismiss="snoozeReminder"
    />

    <div v-if="loading" class="year-summary-state">
      <p>{{ t('common.loading') }}</p>
    </div>

    <div v-else-if="hasError" class="year-summary-state">
      <p>{{ t('dashboard.yearSummaryLoadError') }}</p>
    </div>

    <div v-else-if="!hasBudget" class="year-summary-state">
      <p>{{ t('dashboard.noBudgetForYear', { year: activeYear }) }}</p>
    </div>

    <template v-else>
      <section class="budget-summary">
        <BudgetHero
          :label="t('dashboard.yearIncome')"
          :income="summary.totalIncome"
          :buckets="summary.totalsByGroup"
          :ring-caption="t('dashboard.registered')"
          :ring-value="`${yearProgress}%`"
        />
      </section>

      <section class="groups-section" aria-label="annual-bucket-totals">
        <div
          v-for="bucket in summary.totalsByGroup"
          :key="`annual-total-${bucket.group}`"
          :data-testid="`annual-group-${bucket.group}`"
        >
          <GroupDisplay
            :group="bucket.group"
            :allocated="bucket.allocated"
            :spent="bucket.spent"
            :interactive="false"
          />
        </div>
      </section>

      <RecurringExpensesSection
        :expenses="recurringExpenses"
        :category-label="recurringCategoryLabel"
        @edit="expenseEditor?.openNextPayment($event, 'edit')"
        @end="expenseEditor?.openNextPayment($event, 'remove')"
      />

      <template v-if="yearExpenses.length > 0">
        <section class="page-section" aria-label="year-insights">
          <h2 class="section-heading">{{ t('dashboard.insightsTrend') }}</h2>
          <SpendTrend :rows="trendRows" />
        </section>

        <section class="page-section" aria-label="year-top-categories">
          <h2 class="section-heading">{{ t('dashboard.insightsTopCategories') }}</h2>
          <TopCategories :entries="topEntries" />
        </section>
      </template>

      <p v-else class="insights-empty">{{ t('dashboard.insightsNoData') }}</p>

      <section class="page-section" aria-labelledby="year-months-heading">
        <h2 id="year-months-heading" class="section-heading">{{ t('dashboard.months') }}</h2>
        <div class="months-grid" aria-label="year-month-grid">
          <button
            v-for="month in summary.months"
            :key="`month-${activeYear}-${month.month}`"
            class="month-card"
            type="button"
            :data-testid="`year-month-card-${month.month}`"
            @click="openMonthlyDashboard(month.month)"
          >
            <div class="month-card-header">
              <span class="month-card-title">{{ monthLabel(month.month) }}</span>
              <span class="month-card-income">{{ formatCurrencyValue(month.totalIncome) }}</span>
            </div>

            <p v-if="!month.hasBudget" class="month-empty">
              {{ t('dashboard.noBudgetForPeriod') }}
            </p>

            <div v-else class="month-buckets">
              <div
                v-for="group in groups"
                :key="`month-${month.month}-${group}`"
                class="month-bucket-row"
              >
                <span>{{ t(`groups.${group}`) }}</span>
                <span>{{ formatCurrencyValue(month.buckets[group].spent) }}</span>
              </div>
            </div>
          </button>
        </div>
      </section>
    </template>

    <ExpenseEditor
      ref="expenseEditor"
      scope="series"
      :categories-by-group="categoriesByGroup"
      :category-label="(category) => resolveCategoryLabel(category, category.id)"
      @changed="onExpenseChanged"
    />
  </div>
</template>

<script setup lang="ts">
import { initDatabase } from '@/data/database';
import {
  ensureBudgetYear,
  getActiveBudgetYear,
  getBudgetMonth,
  getCategoriesByGroup,
  getExpensesByYear,
  getRecurringExpenses,
} from '@/data/repositories';
import {
  GROUP_ORDER,
  type Category,
  type CategoryId,
  type Expense,
  type GroupType,
  type RecurringExpense,
} from '@/domain/entities';
import { AppBanner, BudgetHero, GroupDisplay } from '@/shared/components/molecules';
import { useBackupReminder } from '@/shared/composables/useBackupReminder';
import { useCurrency } from '@/shared/composables/useCurrency';
import { currentPeriod, defaultDateInPeriod } from '@/shared/utils/period';
import Button from 'primevue/button';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import ExpenseEditor from '../components/ExpenseEditor.vue';
import RecurringExpensesSection from '../components/RecurringExpensesSection.vue';
import SpendTrend, { type TrendRow } from '../components/SpendTrend.vue';
import TopCategories, { type TopCategoryEntry } from '../components/TopCategories.vue';
import { categoryLabeller } from '../utils/categoryLabel';
import { topCategories } from '../utils/insights';
import { annualSpendingProgress, buildYearSummary } from '../utils/yearSummary';

const route = useRoute();
const router = useRouter();
const { t, te, tm } = useI18n();
const { formatCurrency: formatCurrencyValue } = useCurrency();
const resolveCategoryLabel = categoryLabeller(t, te);
const { reminderDue, snoozeReminder } = useBackupReminder();
const toast = useToast();

const groups = GROUP_ORDER;
const activeYear = ref(new Date().getFullYear());
const loading = ref(true);
const hasError = ref(false);
const summary = ref(buildYearSummary([], activeYear.value));
const hasBudget = computed(() => summary.value.months.some((month) => month.hasBudget));
const yearExpenses = ref<Expense[]>([]);
const categoryById = ref(new Map<CategoryId, Category>());
const recurringExpenses = ref<RecurringExpense[]>([]);
const categoriesByGroup = ref<Record<GroupType, Category[]>>({ needs: [], wants: [], savings: [] });
const expenseEditor = useTemplateRef('expenseEditor');

const TOP_CATEGORY_LIMIT = 5;

const trendRows = computed<TrendRow[]>(() =>
  summary.value.months.map((month) => {
    const byGroup = {} as TrendRow['byGroup'];
    let total = 0;
    for (const group of groups) {
      byGroup[group] = month.buckets[group].spent;
      total += byGroup[group];
    }
    return { initial: monthLabel(month.month).charAt(0).toUpperCase(), byGroup, total };
  }),
);

const topEntries = computed<TopCategoryEntry[]>(() =>
  topCategories(yearExpenses.value, TOP_CATEGORY_LIMIT).map((entry) => ({
    label: resolveCategoryLabel(categoryById.value.get(entry.categoryId), entry.categoryId),
    group: entry.group,
    spent: entry.spent,
  })),
);

const monthNames = computed<string[]>(() => {
  const localized = tm('dashboard.monthNames');

  if (!Array.isArray(localized)) {
    return [];
  }

  return localized.map((month) => String(month));
});

const yearProgress = computed(() => annualSpendingProgress(summary.value));

function toInteger(value: unknown): number | null {
  if (typeof value !== 'string') {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function monthLabel(month: number): string {
  const index = month - 1;
  return monthNames.value[index] ?? String(month);
}

function resolveRouteYear(defaultYear: number): number {
  return toInteger(route.query.year) ?? defaultYear;
}

async function loadYearSummary(year: number, { silent = false } = {}): Promise<void> {
  loading.value = !silent;
  hasError.value = false;

  try {
    const budgetYear = await ensureBudgetYear(year);
    if (year !== activeYear.value) return;
    if (!budgetYear) {
      summary.value = buildYearSummary([], year);
      yearExpenses.value = [];
      return;
    }

    const [months, expenses] = await Promise.all([
      Promise.all(
        Array.from({ length: 12 }, (_, index) => getBudgetMonth(budgetYear.id, index + 1)),
      ),
      getExpensesByYear(budgetYear.id),
    ]);
    if (year !== activeYear.value) return;
    summary.value = buildYearSummary(months, year);
    yearExpenses.value = expenses;
  } catch (error) {
    console.error('Failed to load annual summary', { error, year });
    if (year === activeYear.value) hasError.value = true;
  } finally {
    if (year === activeYear.value) loading.value = false;
  }
}

function openMonthlyDashboard(month: number): void {
  void router.push({
    name: 'month',
    query: {
      year: String(activeYear.value),
      month: String(month),
    },
  });
}

function changeYear(delta: number): void {
  activeYear.value += delta;
  void loadYearSummary(activeYear.value);
}

function recurringCategoryLabel(expense: RecurringExpense): string {
  return resolveCategoryLabel(categoryById.value.get(expense.categoryId), expense.categoryId);
}

async function loadRecurringExpenses(): Promise<void> {
  try {
    recurringExpenses.value = await getRecurringExpenses(defaultDateInPeriod(currentPeriod()));
  } catch (error) {
    console.error('Failed to load recurring expenses', { error });
    toast.add({ severity: 'error', summary: t('transaction.recurringLoadError'), life: 3000 });
  }
}

async function onExpenseChanged(): Promise<void> {
  await Promise.all([loadRecurringExpenses(), loadYearSummary(activeYear.value, { silent: true })]);
}

async function loadCategories(): Promise<void> {
  const perGroup = await Promise.all(
    groups.map((group) => getCategoriesByGroup(group, { includeInactive: true })),
  );
  categoryById.value = new Map(perGroup.flat().map((category) => [category.id, category]));
  categoriesByGroup.value = Object.fromEntries(
    groups.map((group, index) => [group, perGroup[index]!.filter((category) => category.isActive)]),
  ) as Record<GroupType, Category[]>;
}

onMounted(async () => {
  try {
    await initDatabase();

    const budgetYear = await getActiveBudgetYear();
    activeYear.value = resolveRouteYear(budgetYear?.year ?? activeYear.value);

    await Promise.all([
      loadCategories(),
      loadYearSummary(activeYear.value),
      loadRecurringExpenses(),
    ]);
  } catch (error) {
    console.error('Failed to open annual summary', { error, year: activeYear.value });
    hasError.value = true;
    loading.value = false;
  }
});
</script>

<style scoped>
.year-summary-backup {
  margin-bottom: 1rem;
}

.budget-summary {
  margin-bottom: var(--t-space-block);
}

.groups-section {
  margin-bottom: var(--t-space-section);
}

.insights-empty {
  margin: 0 0 var(--t-space-section);
  font-size: 0.8rem;
  color: var(--t-ink-faint);
}

.months-grid {
  display: grid;
  grid-template-columns: repeat(1, minmax(0, 1fr));
  gap: var(--t-space-stack);
}

.month-card {
  width: 100%;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-md);
  background: var(--t-surface);
  box-shadow: var(--t-shadow-hard-sm);
  text-align: left;
  padding: var(--t-card-pad);
}

.month-card-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.75rem;
  margin-bottom: 0.55rem;
}

.month-card-title {
  font-weight: 700;
  font-size: 0.82rem;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.month-card-income {
  color: var(--t-ink-faint);
  font-size: 0.72rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.month-empty {
  color: var(--t-ink-faint);
  font-size: 0.78rem;
}

.month-buckets {
  display: grid;
  gap: 0.3rem;
}

.month-bucket-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.year-summary-state {
  text-align: center;
  color: var(--t-ink-muted);
  padding: 2rem 0;
}

@media (min-width: 768px) {
  .months-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 1024px) {
  .months-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
