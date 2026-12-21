<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="t('transaction.recurringExpenses')"
    :style="{ width: 'min(90vw, 32rem)' }"
  >
    <p v-if="expenses.length === 0">{{ t('transaction.noRecurringExpenses') }}</p>
    <SeriesList
      v-else
      v-slot="{ item }"
      kind="recurring"
      :items="expenses"
      @edit="emit('edit', $event)"
      @end="emit('end', $event)"
    >
      <strong>{{ item.description || categoryLabel(item) }}</strong>
      <span>{{ formatCurrency(item.amount) }}</span>
    </SeriesList>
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
import SeriesList from './SeriesList.vue';

const visible = defineModel<boolean>('visible', { required: true });
defineProps<{ expenses: Expense[]; categoryLabel: (expense: Expense) => string }>();
const emit = defineEmits<{ add: []; edit: [expense: Expense]; end: [expense: Expense] }>();
const { t } = useI18n();
const { formatCurrency } = useCurrency();
</script>
