<template>
  <TransactionSheet
    v-model:visible="visible"
    v-model:amount="amount"
    class="expense-sheet"
    :title="title"
    :month-label="monthLabel"
    amount-id="expense-amount"
    submit-id="expense-submit"
    :submit-label="t('transaction.saveExpense')"
    :can-submit="isValid"
    :busy="busy"
    @submit="submit"
  >
    <TransactionField
      id="expense-description"
      v-model="description"
      :label="t('transaction.concept')"
      :hint="t('common.optional')"
      :placeholder="t('transaction.conceptPlaceholder')"
    />
    <TransactionField
      v-if="mode === 'add'"
      id="expense-date"
      v-model="date"
      :label="t('transaction.date')"
      type="date"
      required
    />
    <PaymentScopeField
      v-else-if="paymentDate"
      id="expense-also-following"
      v-model="alsoFollowing"
      action="edit"
      :date="paymentDate"
    />
    <RepeatField v-if="mode === 'add'" id="expense-repeat" v-model="repeatMonths" />
    <div class="transaction-field" @keydown.esc="dismissCategoryOptions">
      <span id="expense-category-label" class="transaction-label">{{
        t('dashboard.category')
      }}</span>
      <button
        id="expense-category"
        ref="categoryTrigger"
        type="button"
        class="transaction-input expense-category-trigger"
        aria-labelledby="expense-category-label expense-category-value"
        aria-controls="expense-category-options"
        :aria-expanded="showCategoryOptions"
        @click="toggleCategoryOptions"
      >
        <span id="expense-category-value">{{
          selectedCategory ? categoryLabel(selectedCategory) : t('dashboard.selectCategory')
        }}</span>
        <i
          :class="showCategoryOptions ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
          aria-hidden="true"
        ></i>
      </button>
      <div
        v-show="showCategoryOptions"
        id="expense-category-options"
        ref="categoryOptions"
        class="expense-category-options"
      >
        <section
          v-for="group in groups"
          :key="group"
          class="expense-category-group"
          :data-group="group"
          :aria-labelledby="`expense-category-${group}-heading`"
        >
          <h3 :id="`expense-category-${group}-heading`">{{ t(`groups.${group}`) }}</h3>
          <div class="expense-category-choices">
            <button
              v-for="category in categoriesByGroup[group]"
              :key="category.id"
              type="button"
              class="expense-category-choice"
              :data-category-id="category.id"
              :aria-pressed="category.id === categoryId"
              @click="selectCategory(category.id)"
            >
              <i v-if="category.id === categoryId" class="pi pi-check" aria-hidden="true"></i>
              {{ categoryLabel(category) }}
            </button>
          </div>
        </section>
      </div>
      <button
        v-if="onManageCategories"
        type="button"
        data-testid="open-manage-categories"
        class="manage-expense-categories"
        @click="onManageCategories(selectedCategory?.group ?? '')"
      >
        <i class="pi pi-cog" aria-hidden="true"></i> {{ t('dashboard.manageCategories') }}
      </button>
    </div>
  </TransactionSheet>
</template>

<script setup lang="ts">
import type { Category, CategoryId, Expense, GroupType } from '@/domain/entities';
import { GROUP_ORDER, isCalendarDate } from '@/domain/entities';
import TransactionField from '@/shared/components/molecules/TransactionField.vue';
import TransactionSheet from '@/shared/components/molecules/TransactionSheet.vue';
import { fromMinorUnits, isPositiveAmount, toMinorUnits } from '@/shared/utils/money';
import { defaultDateInPeriod, type Period } from '@/shared/utils/period';
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import PaymentScopeField from './PaymentScopeField.vue';
import RepeatField from './RepeatField.vue';

export interface ExpenseSheetSubmit {
  group: GroupType;
  categoryId: CategoryId;
  amount: number;
  description: string;
  date: string;
  alsoFollowing: boolean;
  repeatMonths?: number;
}

const visible = defineModel<boolean>('visible', { required: true });
const props = defineProps<{
  mode: 'add' | 'edit';
  categoriesByGroup: Record<GroupType, Category[]>;
  categoryLabel: (category: Category) => string;
  expense?: Expense | null;
  monthLabel: string;
  period: Period;
  busy?: boolean;
  paymentDate?: string;
  onManageCategories?: (group: GroupType | '') => void;
}>();

const emit = defineEmits<{ submit: [payload: ExpenseSheetSubmit] }>();

const { t } = useI18n();

const groups = GROUP_ORDER;

const amount = ref('');
const description = ref('');
const date = ref('');
const alsoFollowing = ref(false);
const repeatMonths = ref(0);
const categoryId = ref<CategoryId | ''>('');
const showCategoryOptions = ref(false);
const categoryTrigger = useTemplateRef('categoryTrigger');
const categoryOptions = useTemplateRef('categoryOptions');
const selectedCategory = computed(() =>
  groups
    .flatMap((group) => props.categoriesByGroup[group])
    .find((category) => category.id === categoryId.value),
);

const title = computed(() => {
  return t(props.mode === 'edit' ? 'dashboard.editExpense' : 'dashboard.newExpense');
});

const isValid = computed(
  () =>
    isPositiveAmount(amount.value) &&
    !!selectedCategory.value &&
    (props.mode === 'edit' || isCalendarDate(date.value)),
);

function reset(): void {
  showCategoryOptions.value = false;
  date.value = defaultDateInPeriod(props.period);
  alsoFollowing.value = false;
  repeatMonths.value = 0;
  if (props.mode === 'edit' && props.expense) {
    amount.value = fromMinorUnits(props.expense.amount);
    description.value = props.expense.description;
    categoryId.value = props.expense.categoryId;
    return;
  }

  categoryId.value = props.categoriesByGroup.needs[0]?.id ?? '';
  amount.value = '';
  description.value = '';
}

watch(visible, (isVisible) => {
  if (isVisible) reset();
});

async function toggleCategoryOptions(): Promise<void> {
  showCategoryOptions.value = !showCategoryOptions.value;
  if (showCategoryOptions.value) {
    await nextTick();
    categoryOptions.value?.scrollIntoView({ block: 'nearest' });
  }
}

async function closeCategoryOptions(): Promise<void> {
  showCategoryOptions.value = false;
  await nextTick();
  categoryTrigger.value?.focus();
}

function dismissCategoryOptions(event: KeyboardEvent): void {
  if (!showCategoryOptions.value) return;
  event.stopPropagation();
  void closeCategoryOptions();
}

function selectCategory(id: CategoryId): void {
  categoryId.value = id;
  void closeCategoryOptions();
}

function submit(): void {
  const category = selectedCategory.value;
  if (!category) return;
  emit('submit', {
    group: category.group,
    categoryId: category.id,
    amount: toMinorUnits(amount.value),
    description: description.value.trim(),
    date: date.value,
    alsoFollowing: alsoFollowing.value,
    repeatMonths: repeatMonths.value || undefined,
  });
}
</script>

<style scoped>
.expense-category-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  text-align: start;
  cursor: pointer;
}

.expense-category-trigger span,
.expense-category-choice {
  min-width: 0;
  overflow-wrap: anywhere;
}

.expense-category-trigger i {
  color: var(--t-accent);
  font-size: 0.8rem;
}

.expense-category-options {
  display: grid;
  gap: 0.6rem;
  padding: 0.75rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-sm);
  background: var(--t-surface);
}

.expense-category-group + .expense-category-group {
  padding-top: 0.6rem;
  border-top: 1px solid var(--t-hairline);
}

.expense-category-group h3 {
  margin: 0 0 0.35rem;
  font-size: 0.78rem;
  color: var(--t-ink-muted);
}

.expense-category-choices {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.expense-category-choice {
  max-width: 100%;
  min-height: 2.25rem;
  border: 1px solid var(--t-border);
  border-radius: var(--t-r-pill);
  padding: 0.3rem 0.65rem;
  background: var(--t-surface);
  color: var(--t-ink);
  font: inherit;
  font-size: 0.82rem;
  cursor: pointer;
}

.expense-category-choice[aria-pressed='true'] {
  background: var(--group-tint);
  font-weight: 700;
}

.expense-category-choice:focus-visible {
  outline: 2px solid var(--t-accent);
  outline-offset: 1px;
}

.manage-expense-categories {
  justify-self: start;
  font: inherit;
  font-size: 0.85rem;
  font-weight: 600;
  padding: 0.45rem 0;
  border: 0;
  background: transparent;
  color: var(--t-accent);
  cursor: pointer;
}
</style>
