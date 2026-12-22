<template>
  <ExpenseSheet
    v-model:visible="showSheet"
    mode="edit"
    :expense="target?.expense"
    :categories-by-group="categoriesByGroup"
    :category-label="categoryLabel"
    :month-label="sheetLabel"
    :payment-date="scope === 'payment' ? paymentDate : undefined"
    :period="target?.period ?? currentPeriod()"
    :busy="saving"
    :on-manage-categories="onManageCategories"
    @submit="save"
  />

  <Dialog
    v-model:visible="showDelete"
    modal
    :header="t('dashboard.deleteExpense')"
    :style="{ width: '90vw' }"
  >
    <PaymentScopeField
      v-if="paymentDate && scope === 'payment'"
      id="delete-also-following"
      v-model="deleteAlsoFollowing"
      action="delete"
      :date="paymentDate"
    />
    <p v-else-if="paymentDate">
      {{ t('transaction.deleteFollowingPayments', { date: paymentDate }) }}
    </p>
    <p v-else>{{ t('dashboard.confirmDeleteExpense') }}</p>
    <template #footer>
      <Button :label="t('common.cancel')" severity="secondary" @click="showDelete = false" />
      <Button
        id="confirm-expense-delete"
        :label="t('common.delete')"
        icon="pi pi-trash"
        severity="danger"
        @click="confirmDelete"
      />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import {
  deleteExpense,
  ensureBudgetForMovement,
  findRecurringOccurrence,
  updateExpense,
} from '@/data/repositories';
import {
  periodOfDate,
  type Category,
  type Expense,
  type GroupType,
  type RecurringExpense,
} from '@/domain/entities';
import { formatCalendarDate, monthLabel } from '@/shared/utils/calendarDate';
import { currentPeriod, type Period } from '@/shared/utils/period';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import { useToast } from 'primevue/usetoast';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import ExpenseSheet, { type ExpenseSheetSubmit } from './ExpenseSheet.vue';
import PaymentScopeField from './PaymentScopeField.vue';

const props = defineProps<{
  categoriesByGroup: Record<GroupType, Category[]>;
  categoryLabel: (category: Category) => string;
  scope: 'payment' | 'series';
  onManageCategories?: (group: GroupType | '') => void;
}>();
const emit = defineEmits<{ changed: [] }>();
defineExpose({ edit, remove, openNextPayment });

const { t } = useI18n();
const toast = useToast();

const target = ref<{ expense: Expense; period: Period } | null>(null);
const showSheet = ref(false);
const showDelete = ref(false);
const saving = ref(false);
const deleteAlsoFollowing = ref(false);

const paymentDate = computed(() => {
  if (!target.value?.expense.recurringRuleId) return undefined;
  const { expense, period } = target.value;
  return expense.date ? formatCalendarDate(expense.date) : monthLabel(period);
});
const sheetLabel = computed(() =>
  props.scope === 'series' && paymentDate.value
    ? t('transaction.fromPayment', { date: paymentDate.value })
    : monthLabel(target.value?.period ?? currentPeriod()),
);

function applyToFuture(alsoFollowing: boolean): boolean {
  return props.scope === 'series' || alsoFollowing;
}

function edit(expense: Expense, period: Period): void {
  target.value = { expense, period };
  showSheet.value = true;
}

function remove(expense: Expense, period: Period): void {
  target.value = { expense, period };
  deleteAlsoFollowing.value = false;
  showDelete.value = true;
}

async function openNextPayment(
  series: Pick<RecurringExpense, 'id' | 'nextDate'>,
  action: 'edit' | 'remove',
): Promise<void> {
  try {
    await ensureBudgetForMovement(series.nextDate, null);
    const period = periodOfDate(series.nextDate);
    const expense = await findRecurringOccurrence({ ruleId: series.id, ...period });
    if (!expense) throw new Error(`No payment on ${series.nextDate}`);
    (action === 'edit' ? edit : remove)(expense, period);
  } catch (error) {
    console.error('Failed to open the next payment', { ruleId: series.id, error });
    toast.add({ severity: 'error', summary: t('transaction.nextPaymentError'), life: 3000 });
  }
}

async function save(payload: ExpenseSheetSubmit): Promise<void> {
  const expense = target.value?.expense;
  if (!expense || saving.value) return;
  saving.value = true;
  try {
    await updateExpense({
      expenseId: expense.id,
      amount: payload.amount,
      description: payload.description,
      group: payload.group,
      categoryId: payload.categoryId,
      applyToFuture: applyToFuture(payload.alsoFollowing),
    });
    showSheet.value = false;
    emit('changed');
    toast.add({
      severity: 'success',
      summary: t('dashboard.expenseUpdated'),
      detail: t('dashboard.expenseUpdated'),
      life: 3000,
    });
  } catch (error) {
    console.error('Failed to update expense', { error, expenseId: expense.id });
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('dashboard.expenseUpdateError'),
      life: 3000,
    });
  } finally {
    saving.value = false;
  }
}

async function confirmDelete(): Promise<void> {
  const expense = target.value?.expense;
  if (!expense) return;
  try {
    await deleteExpense({
      expenseId: expense.id,
      applyToFuture: applyToFuture(deleteAlsoFollowing.value),
    });
    showDelete.value = false;
    emit('changed');
    toast.add({
      severity: 'success',
      summary: t('dashboard.expenseDeleted'),
      detail: t('dashboard.expenseDeleted'),
      life: 3000,
    });
  } catch (error) {
    console.error('Failed to delete expense', { error, expenseId: expense.id });
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('dashboard.expenseDeleteError'),
      life: 3000,
    });
  }
}
</script>
