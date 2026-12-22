<template>
  <section class="page-section" aria-labelledby="recurring-expenses-heading">
    <h2 id="recurring-expenses-heading" class="section-heading">
      {{ t('transaction.recurringExpenses') }}
    </h2>
    <div v-if="expenses.length === 0" class="recurring-empty">
      <p>{{ t('transaction.noRecurringExpenses') }}</p>
      <p>{{ t('transaction.recurringHowTo') }}</p>
    </div>
    <MovementList
      v-else
      :items="items"
      :edit-label="() => t('dashboard.editExpense')"
      :delete-label="() => t('dashboard.deleteExpense')"
      :test-ids="{
        row: 'recurring-expense',
        edit: 'edit-recurring-expense',
        delete: 'end-recurring-expense',
      }"
      @edit="emit('edit', $event)"
      @delete="emit('end', $event)"
    />
  </section>
</template>

<script setup lang="ts">
import type { RecurringExpense } from '@/domain/entities';
import MovementList, { type MovementItem } from '@/shared/components/molecules/MovementList.vue';
import { formatCalendarDate } from '@/shared/utils/calendarDate';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { repeatLabel } from '../utils/repeatLabel';

const props = defineProps<{
  expenses: RecurringExpense[];
  categoryLabel: (expense: RecurringExpense) => string;
}>();
const emit = defineEmits<{
  edit: [expense: RecurringExpense];
  end: [expense: RecurringExpense];
}>();
const { t } = useI18n();

const items = computed<MovementItem<RecurringExpense>[]>(() =>
  props.expenses.map((expense) => ({
    id: expense.id,
    source: expense,
    title: expense.description || props.categoryLabel(expense),
    amount: expense.amount,
    detail: t('transaction.nextPayment', { date: formatCalendarDate(expense.nextDate) }),
    tags: [{ label: repeatLabel(t, expense.intervalMonths), tone: 'repeat' }],
  })),
);
</script>

<style scoped>
.recurring-empty {
  display: grid;
  gap: 0.75rem;
  color: var(--t-ink-faint);
  font-size: 0.8rem;
}

.recurring-empty p {
  margin: 0;
}
</style>
