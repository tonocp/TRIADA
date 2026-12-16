<template>
  <div class="transaction-field">
    <label class="transaction-label" :for="id">{{ label }}</label>
    <DatePicker
      :model-value="selected"
      :input-id="id"
      :pt="{ pcInputText: { root: { 'aria-describedby': `${id}-hint` } } }"
      view="month"
      date-format="MM yy"
      :manual-input="false"
      update-model-type="date"
      fluid
      @update:model-value="select"
    />
    <p :id="`${id}-hint`" class="month-field-hint">{{ hint }}</p>
  </div>
</template>

<script setup lang="ts">
import type { Period } from '@/shared/utils/period';
import DatePicker from 'primevue/datepicker';
import { computed } from 'vue';

defineProps<{ id: string; label: string; hint: string }>();
const period = defineModel<Period>({ required: true });
const selected = computed(() => new Date(period.value.year, period.value.month - 1, 1));

function select(value: unknown): void {
  if (value instanceof Date) {
    period.value = { year: value.getFullYear(), month: value.getMonth() + 1 };
  }
}
</script>

<style scoped>
.transaction-field :deep(.p-inputtext) {
  min-height: 2.75rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-sm);
  color: var(--t-ink);
}

.month-field-hint {
  margin: 0;
  color: var(--t-ink-muted);
  font-size: 0.82rem;
}
</style>
