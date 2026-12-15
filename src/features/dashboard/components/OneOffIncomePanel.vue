<template>
  <section
    v-if="month.oneOffIncomes?.length"
    class="income-panel"
    :aria-label="t('oneOffIncome.title')"
  >
    <p class="income-breakdown">
      {{
        t('oneOffIncome.breakdown', {
          regular: formatCurrency(month.monthlyIncome),
          extras: formatCurrency(totalOneOffIncome(month.oneOffIncomes)),
        })
      }}
    </p>
    <ul class="income-list" data-testid="one-off-income-list">
      <li v-for="entry in month.oneOffIncomes" :key="entry.id" class="income-row">
        <div class="income-details">
          <strong>{{ entry.description }}</strong>
          <span>{{ formatDate(entry.date) }} · {{ formatCurrency(entry.amount) }}</span>
        </div>
        <Button
          data-testid="edit-one-off-income"
          :aria-label="t('oneOffIncome.editEntry', { description: entry.description })"
          icon="pi pi-pencil"
          text
          @click="openEditor(entry)"
        />
        <Button
          data-testid="delete-one-off-income"
          :aria-label="t('oneOffIncome.deleteEntry', { description: entry.description })"
          icon="pi pi-trash"
          severity="danger"
          text
          @click="
            pendingDelete = entry;
            showDelete = true;
          "
        />
      </li>
    </ul>
  </section>

  <TransactionSheet
    v-model:visible="showEditor"
    v-model:amount="amount"
    :title="t(editingId ? 'oneOffIncome.edit' : 'oneOffIncome.new')"
    :month-label="editorMonthLabel"
    amount-id="one-off-amount"
    submit-id="save-one-off-income"
    :submit-label="t('oneOffIncome.save')"
    :can-submit="canSave"
    :busy="busy"
    @submit="save"
  >
    <div class="transaction-field">
      <label class="transaction-label" for="one-off-description">{{
        t('oneOffIncome.description')
      }}</label>
      <input id="one-off-description" v-model="description" class="transaction-input" />
    </div>
    <div class="transaction-field">
      <label class="transaction-label" for="one-off-date">{{ t('oneOffIncome.date') }}</label>
      <input id="one-off-date" v-model="date" class="transaction-input income-date" type="date" />
    </div>
    <p v-if="validDate && !loadingBudget && !targetSplit" class="income-period-error" role="alert">
      {{ t('oneOffIncome.noBudget') }}
    </p>
    <section class="income-split" aria-labelledby="one-off-split-title">
      <div class="income-split-heading">
        <h3 id="one-off-split-title">{{ t('oneOffIncome.split') }}</h3>
        <Button
          id="one-off-custom-split"
          :label="t(custom ? 'oneOffIncome.useUsual' : 'oneOffIncome.custom')"
          :aria-expanded="custom"
          aria-controls="one-off-split-editor"
          text
          size="small"
          @click="toggleCustomSplit"
        />
      </div>
      <dl class="income-preview">
        <div v-for="group in GROUP_ORDER" :key="group" :data-group="group">
          <dt>
            <span class="income-group-dot" aria-hidden="true"></span>{{ t(`groups.${group}`) }}
          </dt>
          <dd :data-testid="`income-share-${group}`">
            {{ preview ? formatCurrency(preview[group]) : '—' }}
          </dd>
        </div>
      </dl>
      <div id="one-off-split-editor" :hidden="!custom">
        <BudgetSplitEditor v-if="custom" v-model="customSplit" />
      </div>
    </section>
  </TransactionSheet>

  <Dialog
    v-model:visible="showDelete"
    :header="t('oneOffIncome.delete')"
    :closable="!busy"
    :close-on-escape="!busy"
    modal
    :style="dialogStyle"
  >
    <p>{{ t('oneOffIncome.confirmDelete', { description: pendingDelete?.description }) }}</p>
    <template #footer>
      <Button
        :label="t('common.cancel')"
        severity="secondary"
        :disabled="busy"
        @click="showDelete = false"
      />
      <Button
        id="confirm-delete-one-off-income"
        :label="t('oneOffIncome.delete')"
        severity="danger"
        :loading="busy"
        @click="remove"
      />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import {
  deleteOneOffIncome,
  getBudgetMonth,
  getBudgetYearByYear,
  saveOneOffIncome,
} from '@/data/repositories';
import {
  DEFAULT_GROUP_SPLIT,
  GROUP_ORDER,
  incomePeriod,
  isIncomeDate,
  isValidBudgetSplit,
  splitOneOffIncome,
  totalOneOffIncome,
  type BudgetMonth,
  type BudgetSplit,
  type BudgetYear,
  type OneOffIncome,
} from '@/domain/entities';
import BudgetSplitEditor from '@/shared/components/molecules/BudgetSplitEditor.vue';
import TransactionSheet from '@/shared/components/molecules/TransactionSheet.vue';
import { useCurrency } from '@/shared/composables/useCurrency';
import { getIntlLocale, getLocale } from '@/shared/i18n';
import { fromMinorUnits, isPositiveAmount, toMinorUnits } from '@/shared/utils/money';
import { currentPeriod } from '@/shared/utils/period';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import { useToast } from 'primevue/usetoast';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{ month: BudgetMonth; budgetYear: BudgetYear }>();
const emit = defineEmits<{ changed: [] }>();
defineExpose({ openEditor });
const { t } = useI18n();
const { formatCurrency } = useCurrency();
const toast = useToast();
const dialogStyle = { width: 'min(90vw, 32rem)' };

const showEditor = ref(false);
const showDelete = ref(false);
const busy = ref(false);
const pendingDelete = ref<OneOffIncome>();
const editingId = ref<string>();
const description = ref('');
const amount = ref('');
const date = ref('');
const custom = ref(false);
const customSplit = ref<BudgetSplit>({ ...DEFAULT_GROUP_SPLIT });
const targetSplit = ref<BudgetSplit>();
const loadingBudget = ref(false);
const validDate = computed(() => isIncomeDate(date.value));
const editorMonthLabel = computed(() =>
  validDate.value
    ? new Intl.DateTimeFormat(getIntlLocale(getLocale()), {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(`${date.value}T00:00:00Z`))
    : undefined,
);
const minorAmount = computed(() => toMinorUnits(amount.value));
const appliedSplit = computed(() => (custom.value ? customSplit.value : targetSplit.value));
const preview = computed(() => {
  const split = appliedSplit.value;
  return split &&
    isValidBudgetSplit(split) &&
    isPositiveAmount(amount.value) &&
    Number.isSafeInteger(minorAmount.value)
    ? splitOneOffIncome(minorAmount.value, split)
    : undefined;
});
const canSave = computed(
  () =>
    !busy.value &&
    !loadingBudget.value &&
    validDate.value &&
    !!targetSplit.value &&
    !!description.value.trim() &&
    !!preview.value,
);

const datePeriod = computed(() => (validDate.value ? date.value.slice(0, 7) : ''));

watch([showEditor, datePeriod], async ([visible, period], _, onCleanup) => {
  targetSplit.value = undefined;
  loadingBudget.value = false;
  if (!visible || !period) return;
  const { year, month } = incomePeriod(date.value);
  if (year === props.month.year && month === props.month.month) {
    targetSplit.value = props.budgetYear.split;
    return;
  }
  let stale = false;
  onCleanup(() => {
    stale = true;
  });
  loadingBudget.value = true;
  try {
    const budget =
      year === props.budgetYear.year ? props.budgetYear : await getBudgetYearByYear(year);
    if (budget && (await getBudgetMonth(budget.id, month)) && !stale)
      targetSplit.value = budget.split;
  } catch (error) {
    console.error('Failed to load budget for one-off income', { year, month, error });
    if (!stale) notifyError('oneOffIncome.loadError');
  } finally {
    if (!stale) loadingBudget.value = false;
  }
});

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function openEditor(entry?: OneOffIncome): void {
  const { year, month } = props.month;
  const now = currentPeriod();
  const day = now.year === year && now.month === month ? new Date().getDate() : 1;
  editingId.value = entry?.id;
  description.value = entry?.description ?? '';
  amount.value = entry ? fromMinorUnits(entry.amount) : '';
  date.value = entry?.date ?? `${year}-${pad(month)}-${pad(day)}`;
  custom.value = !!entry;
  customSplit.value = { ...(entry?.split ?? props.budgetYear.split) };
  showEditor.value = true;
}

function toggleCustomSplit(): void {
  custom.value = !custom.value;
  if (custom.value && !editingId.value && targetSplit.value)
    customSplit.value = { ...targetSplit.value };
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(getIntlLocale(getLocale()), {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

function notifyError(key: string): void {
  toast.add({ severity: 'error', summary: t(key), life: 3500 });
}

async function save(): Promise<void> {
  busy.value = true;
  try {
    await saveOneOffIncome({
      id: editingId.value,
      amount: minorAmount.value,
      date: date.value,
      description: description.value,
      split: appliedSplit.value,
    });
    showEditor.value = false;
    emit('changed');
  } catch (error) {
    console.error('Failed to save one-off income', {
      id: editingId.value,
      date: date.value,
      error,
    });
    notifyError('oneOffIncome.saveError');
  } finally {
    busy.value = false;
  }
}

async function remove(): Promise<void> {
  if (!pendingDelete.value || busy.value) return;
  const { id } = pendingDelete.value;
  busy.value = true;
  try {
    await deleteOneOffIncome(id);
    showDelete.value = false;
    emit('changed');
  } catch (error) {
    console.error('Failed to delete one-off income', { id, error });
    notifyError('oneOffIncome.deleteError');
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.income-date {
  /* iOS WebKit applies its own sizing and centering to native date fields. */
  -webkit-appearance: none;
  appearance: none;
  display: block;
  max-inline-size: 100%;
  block-size: 2.75rem;
}
.income-date::-webkit-date-and-time-value {
  margin: 0;
  min-inline-size: 0;
  text-align: start;
}
.income-panel {
  display: grid;
  gap: 0.65rem;
}
.income-breakdown {
  margin: 0;
  color: var(--t-ink-faint);
  font-size: 0.9rem;
}
.income-list {
  display: grid;
  gap: 0.5rem;
  list-style: none;
  margin: 0;
  padding: 0;
}
.income-row {
  display: flex;
  align-items: center;
  padding: 0.35rem 0.5rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-sm);
}
.income-details {
  display: grid;
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.income-details span {
  font-size: 0.85rem;
}
.income-split {
  display: grid;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem 0.75rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-sm);
}
.income-split-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.25rem 0.5rem;
}
.income-split-heading h3 {
  margin: 0;
  font-size: 0.9rem;
}
.income-period-error,
.income-preview,
.income-preview dd {
  margin: 0;
}
.income-preview div {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
.income-preview div + div {
  margin-top: 0.25rem;
}
.income-preview dt {
  display: flex;
  gap: 0.45rem;
  align-items: center;
  font-size: 0.85rem;
}
.income-preview dd {
  white-space: nowrap;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.income-group-dot {
  flex: none;
  width: 0.55rem;
  height: 0.55rem;
  border: 1px solid var(--t-border);
  border-radius: 50%;
  background: var(--group-color);
}
</style>
