<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="t('transaction.periodicExpenses')"
    :style="{ width: 'min(90vw, 32rem)' }"
  >
    <SeriesList
      v-slot="{ item }"
      kind="periodic"
      :items="expenses"
      @edit="emit('edit', $event)"
      @end="emit('end', $event)"
    >
      <strong>{{ item.description || categoryLabel(item) }}</strong>
      <span>{{ formatCurrency(item.amount) }} · {{ repeatLabel(t, item.intervalMonths) }}</span>
      <span>{{ t('transaction.nextPayment', { date: formatCalendarDate(item.nextDate) }) }}</span>
    </SeriesList>
  </Dialog>
</template>

<script setup lang="ts">
import type { PeriodicExpense } from '@/domain/entities';
import { useCurrency } from '@/shared/composables/useCurrency';
import { formatCalendarDate } from '@/shared/utils/calendarDate';
import Dialog from 'primevue/dialog';
import { useI18n } from 'vue-i18n';
import { repeatLabel } from '../utils/repeatLabel';
import SeriesList from './SeriesList.vue';

const visible = defineModel<boolean>('visible', { required: true });
defineProps<{
  expenses: PeriodicExpense[];
  categoryLabel: (expense: PeriodicExpense) => string;
}>();
const emit = defineEmits<{ edit: [expense: PeriodicExpense]; end: [expense: PeriodicExpense] }>();
const { t } = useI18n();
const { formatCurrency } = useCurrency();
</script>
