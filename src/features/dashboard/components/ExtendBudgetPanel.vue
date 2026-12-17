<template>
  <section v-if="needed && (extension || !exists)" class="extend-budget">
    <h2>{{ t(exists ? 'dashboard.noIncomeForYear' : 'dashboard.noBudgetForYear', { year }) }}</h2>
    <template v-if="extension">
      <p>
        {{
          t(exists ? 'dashboard.completeBudgetIntro' : 'dashboard.extendBudgetIntro', {
            source: extension.source.year,
          })
        }}
      </p>
      <Button
        id="extend-budget"
        :label="actionLabel(exists)"
        icon="pi pi-calendar-plus"
        @click="open"
      />
    </template>
  </section>
  <TransactionSheet
    v-model:visible="visible"
    v-model:amount="income"
    :title="actionLabel(completing)"
    :month-label="t('dashboard.monthlyIncome')"
    amount-id="extend-budget-income"
    submit-id="extend-budget-submit"
    :submit-label="t(completing ? 'common.save' : 'dashboard.extendBudgetSubmit')"
    :can-submit="isPositiveAmount(income)"
    :busy="busy"
    @submit="save"
  >
    <small class="extend-budget-hint">{{ t('dashboard.extendBudgetHint', { year }) }}</small>
    <CheckboxField
      v-if="recurringTotal"
      id="extend-budget-recurring"
      v-model="includeRecurring"
      :label="t('dashboard.extendBudgetRecurring', { amount: formatCurrency(recurringTotal) })"
    />
  </TransactionSheet>
</template>

<script setup lang="ts">
import { extendBudget, getBudgetExtension } from '@/data/repositories';
import type { BudgetExtension } from '@/domain/entities';
import CheckboxField from '@/shared/components/molecules/CheckboxField.vue';
import TransactionSheet from '@/shared/components/molecules/TransactionSheet.vue';
import { useCurrency } from '@/shared/composables/useCurrency';
import { fromMinorUnits, isPositiveAmount, toMinorUnits } from '@/shared/utils/money';
import Button from 'primevue/button';
import { useToast } from 'primevue/usetoast';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{
  year: number;
  needed: boolean;
  exists: boolean;
  revision?: number;
}>();
const emit = defineEmits<{ extended: [] }>();
const { t } = useI18n();
const { formatCurrency } = useCurrency();
const toast = useToast();

const extension = ref<BudgetExtension | null>(null);
const visible = ref(false);
const busy = ref(false);
const completing = ref(false);
const income = ref('');
const includeRecurring = ref(true);
const recurringTotal = computed(
  () => extension.value?.recurring.reduce((total, item) => total + item.amount, 0) ?? 0,
);

watch(
  () => [props.year, props.needed, props.revision] as const,
  async ([year, needed], previous, onCleanup) => {
    let current = true;
    onCleanup(() => (current = false));
    if (!needed || year !== previous?.[0]) extension.value = null;
    if (!needed) return;

    try {
      const result = await getBudgetExtension(year);
      if (current) extension.value = result;
    } catch (error) {
      console.error('Failed to read the budget to extend', { error, year });
    }
  },
  { immediate: true },
);

function actionLabel(complete: boolean): string {
  return t(complete ? 'dashboard.completeBudget' : 'dashboard.extendBudget', { year: props.year });
}

function open(): void {
  income.value = fromMinorUnits(extension.value?.monthlyIncome ?? 0);
  includeRecurring.value = true;
  completing.value = props.exists;
  visible.value = true;
}

async function save(): Promise<void> {
  if (busy.value) return;
  const { year } = props;
  busy.value = true;
  try {
    await extendBudget(year, {
      monthlyIncome: toMinorUnits(income.value),
      includeRecurring: includeRecurring.value,
    });
    visible.value = false;
    emit('extended');
    toast.add({
      severity: 'success',
      summary: t('setup.budgetCreated'),
      detail: t('dashboard.extendBudgetDone', { year }),
      life: 3000,
    });
  } catch (error) {
    console.error('Failed to extend the budget', { error, year });
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('setup.errorCreating'),
      life: 3000,
    });
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.extend-budget {
  display: grid;
  justify-items: center;
  gap: 0.75rem;
  margin: 2rem 0;
  text-align: center;
}

.extend-budget h2,
.extend-budget p {
  margin: 0;
}

.extend-budget h2 {
  font-size: 1.1rem;
  font-weight: 700;
}

.extend-budget p,
.extend-budget-hint {
  color: var(--t-ink-muted);
}
</style>
