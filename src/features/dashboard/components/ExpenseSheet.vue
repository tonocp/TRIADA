<template>
  <TransactionSheet
    v-model:visible="visible"
    v-model:amount="amount"
    class="expense-sheet"
    :title="labels.title"
    :month-label="monthLabel"
    amount-id="expense-amount"
    submit-id="expense-submit"
    :submit-label="t('transaction.saveExpense')"
    :can-submit="isValid"
    :busy="busy"
    @submit="submit"
  >
    <span class="transaction-label">{{ t('dashboard.category') }}</span>
    <div class="expense-chip-row" data-testid="expense-group-selector">
      <button
        v-for="g in groups"
        :key="`group-${g}`"
        type="button"
        class="expense-chip"
        :class="{ 'expense-chip--on': group === g }"
        :data-group="g"
        @click="group = g"
      >
        {{ t(`groups.${g}`) }}
      </button>
    </div>
    <div class="expense-chip-row" data-testid="expense-category-list">
      <button
        v-for="category in categoriesForGroup"
        :key="`cat-${category.id}`"
        type="button"
        class="expense-chip"
        :class="{ 'expense-chip--on': categoryId === category.id }"
        :data-group="group || undefined"
        @click="categoryId = category.id"
      >
        {{ categoryLabel(category) }}
      </button>
      <button
        type="button"
        data-testid="open-manage-categories"
        class="expense-chip expense-chip--ghost"
        @click="$emit('manage-categories', group)"
      >
        <i class="pi pi-cog" aria-hidden="true"></i> {{ t('dashboard.manageCategories') }}
      </button>
    </div>

    <label class="transaction-label" for="expense-description">
      {{ t('dashboard.description') }}
      <span class="expense-sheet-optional">· {{ t('common.optional') }}</span>
    </label>
    <input
      id="expense-description"
      v-model="description"
      class="transaction-input"
      :placeholder="t('dashboard.descriptionPlaceholder')"
    />

    <label v-if="showRecurringToggle" class="expense-sheet-toggle">
      <Checkbox v-model="recurringFlag" binary input-id="expense-recurring" />
      <span>{{ labels.recurring }}</span>
    </label>
  </TransactionSheet>
</template>

<script setup lang="ts">
import type { Category, CategoryId, Expense, GroupType } from '@/domain/entities';
import { GROUP_ORDER } from '@/domain/entities';
import TransactionSheet from '@/shared/components/molecules/TransactionSheet.vue';
import { fromMinorUnits, isPositiveAmount, toMinorUnits } from '@/shared/utils/money';
import Checkbox from 'primevue/checkbox';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

export interface ExpenseSheetSubmit {
  group: GroupType;
  categoryId: CategoryId;
  amount: number;
  description: string;
  isRecurring: boolean;
  applyToFuture: boolean;
}

const visible = defineModel<boolean>('visible', { required: true });
const props = defineProps<{
  mode: 'add' | 'edit';
  categoriesByGroup: Record<GroupType, Category[]>;
  categoryLabel: (category: Category) => string;
  expense?: Expense | null;
  monthLabel?: string;
  busy?: boolean;
}>();

const emit = defineEmits<{
  'manage-categories': [group: GroupType | ''];
  submit: [payload: ExpenseSheetSubmit];
}>();

const { t } = useI18n();

const groups = GROUP_ORDER;

const amount = ref('');
const description = ref('');
const group = ref<GroupType | ''>('');
const categoryId = ref<CategoryId | ''>('');
const recurringFlag = ref(false);

const labels = computed(() =>
  props.mode === 'edit'
    ? {
        title: t('dashboard.editExpense'),
        recurring: t('dashboard.applyToFutureMonths'),
      }
    : {
        title: t('dashboard.newExpense'),
        recurring: t('dashboard.recurringExpense'),
      },
);

const categoriesForGroup = computed<Category[]>(() =>
  group.value === '' ? [] : props.categoriesByGroup[group.value],
);

const showRecurringToggle = computed(
  () => props.mode === 'add' || props.expense?.recurringRuleId != null,
);

const isValid = computed(() => isPositiveAmount(amount.value) && categoryId.value !== '');

function firstCategoryId(forGroup: GroupType): CategoryId | '' {
  return props.categoriesByGroup[forGroup][0]?.id ?? '';
}

function reset(): void {
  if (props.mode === 'edit' && props.expense) {
    amount.value = fromMinorUnits(props.expense.amount);
    description.value = props.expense.description;
    group.value = props.expense.group;
    categoryId.value = props.expense.categoryId;
    recurringFlag.value = props.expense.recurringRuleId != null;
    return;
  }

  group.value = 'needs';
  categoryId.value = firstCategoryId('needs');
  amount.value = '';
  description.value = '';
  recurringFlag.value = false;
}

watch(visible, (isVisible) => {
  if (isVisible) reset();
});

watch(group, (nextGroup) => {
  if (nextGroup === '') {
    return;
  }
  const owns = props.categoriesByGroup[nextGroup].some((c) => c.id === categoryId.value);
  if (!owns) {
    categoryId.value = firstCategoryId(nextGroup);
  }
});

function submit(): void {
  if (group.value === '' || categoryId.value === '') {
    return;
  }
  emit('submit', {
    group: group.value,
    categoryId: categoryId.value,
    amount: toMinorUnits(amount.value),
    description: description.value.trim(),
    isRecurring: props.mode === 'add' && recurringFlag.value,
    applyToFuture: props.mode === 'edit' && recurringFlag.value,
  });
}
</script>

<style scoped>
.expense-sheet-optional {
  font-weight: 600;
  text-transform: none;
  letter-spacing: 0;
}

.expense-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.expense-chip {
  font: inherit;
  font-size: 0.78rem;
  font-weight: 600;
  padding: 0.4rem 0.7rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-pill);
  background: var(--t-surface);
  color: var(--t-ink-muted);
  cursor: pointer;
}

.expense-chip--on {
  background: var(--group-tint, var(--t-needs-tint));
  color: var(--t-ink);
  font-weight: 700;
  box-shadow: var(--t-shadow-hard-sm);
}

.expense-chip--ghost {
  border-style: dashed;
  color: var(--t-ink-faint);
}

.expense-sheet-toggle {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 0.85rem;
  font-weight: 600;
  padding: 0.5rem 0;
}
</style>
