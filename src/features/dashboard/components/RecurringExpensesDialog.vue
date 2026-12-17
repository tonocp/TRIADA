<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="t('transaction.recurringExpenses')"
    :style="{ width: 'min(90vw, 32rem)' }"
  >
    <p v-if="expenses.length === 0">{{ t('transaction.noRecurringExpenses') }}</p>
    <ul v-else class="recurring-expenses">
      <li
        v-for="expense in expenses"
        :key="expense.id"
        class="recurring-expense"
        data-testid="recurring-expense"
      >
        <div class="recurring-expense-details">
          <strong>{{ expense.description || categoryLabel(expense) }}</strong>
          <span>{{ formatCurrency(expense.amount) }}</span>
        </div>
        <div class="recurring-expense-actions">
          <Button
            icon="pi pi-pencil"
            text
            rounded
            severity="secondary"
            :aria-label="t('dashboard.editExpense')"
            data-testid="edit-recurring-expense"
            @click="emit('edit', expense)"
          />
          <Button
            icon="pi pi-trash"
            text
            rounded
            severity="danger"
            :aria-label="t('transaction.endRecurringExpense')"
            data-testid="end-recurring-expense"
            @click="emit('end', expense)"
          />
        </div>
      </li>
    </ul>
    <template #footer>
      <Button
        id="add-recurring-expense"
        :label="t('transaction.newRecurringExpense')"
        icon="pi pi-plus"
        @click="emit('add')"
      />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import type { Expense } from '@/domain/entities';
import { useCurrency } from '@/shared/composables/useCurrency';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import { useI18n } from 'vue-i18n';

const visible = defineModel<boolean>('visible', { required: true });
defineProps<{ expenses: Expense[]; categoryLabel: (expense: Expense) => string }>();
const emit = defineEmits<{ add: []; edit: [expense: Expense]; end: [expense: Expense] }>();
const { t } = useI18n();
const { formatCurrency } = useCurrency();
</script>

<style scoped>
.recurring-expenses {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 0.75rem;
}

.recurring-expense {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  padding: 0.875rem;
  border: 1px solid var(--p-input-border-color);
  border-radius: 10px;
  background: var(--p-content-background);
}

.recurring-expense-details {
  display: grid;
  gap: 0.15rem;
  overflow-wrap: anywhere;
}

.recurring-expense-details span {
  color: var(--p-text-muted-color);
  font-variant-numeric: tabular-nums;
}

.recurring-expense-actions {
  display: flex;
  align-items: center;
  gap: 0.125rem;
}

.recurring-expense-actions .p-button {
  width: 2.75rem;
  height: 2.75rem;
}
</style>
