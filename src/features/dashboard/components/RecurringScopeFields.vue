<template>
  <div class="recurring-scope">
    <CheckboxField
      :id="`${id}-only-month`"
      :model-value="scope.onlyMonth"
      :label="t('transaction.onlyThisMonth')"
      @update:model-value="scope = { ...scope, onlyMonth: $event }"
    />
    <MonthField
      :id="`${id}-month`"
      :model-value="scope.period"
      :label="t(scope.onlyMonth ? 'transaction.month' : 'transaction.effectiveDate')"
      :hint="t(scope.onlyMonth ? 'transaction.onlyMonthHint' : 'transaction.fromMonthHint')"
      @update:model-value="scope = { ...scope, period: $event }"
    />
  </div>
</template>

<script setup lang="ts">
import CheckboxField from '@/shared/components/molecules/CheckboxField.vue';
import MonthField from '@/shared/components/molecules/MonthField.vue';
import type { Period } from '@/shared/utils/period';
import { useI18n } from 'vue-i18n';

export interface RecurringScope {
  period: Period;
  onlyMonth: boolean;
}

defineProps<{ id: string }>();
const scope = defineModel<RecurringScope>({ required: true });
const { t } = useI18n();
</script>

<style scoped>
.recurring-scope {
  display: grid;
  gap: 0.65rem;
}
</style>
