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
    <TransactionField
      id="expense-description"
      v-model="description"
      :label="t('dashboard.description')"
      :hint="t('common.optional')"
      :placeholder="t('dashboard.descriptionPlaceholder')"
    />
    <TransactionField
      v-if="mode === 'add'"
      id="expense-date"
      v-model="date"
      :label="t('transaction.date')"
      type="date"
      :min="dateBounds.min"
      :max="dateBounds.max"
      required
    />
    <p v-if="!isDateValid" class="expense-date-error" role="alert">
      {{ t('transaction.dateOutsideMonth') }}
    </p>
    <div class="transaction-field">
      <span class="transaction-label">{{ t('dashboard.category') }}</span>
      <div class="expense-chip-row expense-chip-groups" data-testid="expense-group-selector">
        <button
          v-for="g in groups"
          :key="`group-${g}`"
          type="button"
          class="expense-chip"
          :class="{ 'expense-chip--on': group === g }"
          :aria-label="t(`groups.${g}`)"
          :aria-pressed="group === g"
          :data-group="g"
          @click="group = g"
        >
          {{ t(`transaction.shortGroups.${g}`) }}
        </button>
      </div>
      <div class="expense-chip-row" data-testid="expense-category-list">
        <button
          v-for="category in categoriesForGroup"
          :key="`cat-${category.id}`"
          type="button"
          class="expense-chip"
          :class="{ 'expense-chip--on': categoryId === category.id }"
          :aria-pressed="categoryId === category.id"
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
    </div>

    <label v-if="showRecurringToggle" class="expense-sheet-toggle">
      <Checkbox v-model="recurringFlag" binary input-id="expense-recurring" />
      <span>{{ labels.recurring }}</span>
    </label>
  </TransactionSheet>
</template>

<script setup lang="ts">
import type { Category, CategoryId, Expense, GroupType } from '@/domain/entities';
import { GROUP_ORDER } from '@/domain/entities';
import TransactionField from '@/shared/components/molecules/TransactionField.vue';
import TransactionSheet from '@/shared/components/molecules/TransactionSheet.vue';
import { fromMinorUnits, isPositiveAmount, toMinorUnits } from '@/shared/utils/money';
import { dateInPeriod, defaultDateInPeriod, type Period } from '@/shared/utils/period';
import Checkbox from 'primevue/checkbox';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

export interface ExpenseSheetSubmit {
  group: GroupType;
  categoryId: CategoryId;
  amount: number;
  description: string;
  date?: string;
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
  period: Period;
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
const date = ref('');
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

const dateBounds = computed(() => ({
  min: dateInPeriod(props.period, 1),
  max: dateInPeriod(props.period, 31),
}));

const isDateValid = computed(
  () =>
    props.mode === 'edit' ||
    (date.value >= dateBounds.value.min && date.value <= dateBounds.value.max),
);

const isValid = computed(
  () => isPositiveAmount(amount.value) && categoryId.value !== '' && isDateValid.value,
);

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
  date.value = defaultDateInPeriod(props.period);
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
    date: props.mode === 'add' ? date.value : undefined,
    isRecurring: props.mode === 'add' && recurringFlag.value,
    applyToFuture: props.mode === 'edit' && recurringFlag.value,
  });
}
</script>

<style scoped>
.expense-date-error {
  margin: 0;
}

.expense-chip-row {
  display: flex;
  gap: 0.4rem;
  overflow-x: auto;
  padding: 2px 3px 4px 2px;
}

.expense-chip-groups {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.expense-chip-groups .expense-chip {
  padding-inline: 0.2rem;
}

.expense-chip {
  flex: none;
  white-space: nowrap;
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
