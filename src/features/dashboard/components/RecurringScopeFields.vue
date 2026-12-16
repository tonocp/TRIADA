<template>
  <div class="recurring-scope">
    <label class="recurring-scope-toggle">
      <Checkbox
        :model-value="scope.onlyMonth"
        binary
        :input-id="`${id}-only-month`"
        @update:model-value="scope = { ...scope, onlyMonth: $event }"
      />
      <span>{{ t('transaction.onlyThisMonth') }}</span>
    </label>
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
import MonthField from '@/shared/components/molecules/MonthField.vue';
import type { Period } from '@/shared/utils/period';
import Checkbox from 'primevue/checkbox';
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

.recurring-scope-toggle {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.75rem;
  font-size: 0.85rem;
  font-weight: 600;
}
</style>
