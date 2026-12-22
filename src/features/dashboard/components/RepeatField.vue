<template>
  <div class="transaction-field repeat-field">
    <label class="transaction-label" :for="id">
      {{ t('transaction.repeatEvery') }}
      <span class="transaction-field-hint">· {{ t('common.optional') }}</span>
    </label>
    <div class="repeat-field-row">
      <div class="repeat-field-counter">
        <button
          type="button"
          class="repeat-field-step"
          data-testid="repeat-less"
          :aria-label="t('transaction.repeatLess')"
          :disabled="months === 0"
          @click="months -= 1"
        >
          <i class="pi pi-minus" aria-hidden="true"></i>
        </button>
        <input
          :id="id"
          class="transaction-input repeat-field-input"
          type="text"
          inputmode="numeric"
          pattern="[0-9]*"
          autocomplete="off"
          :aria-describedby="`${id}-description`"
          :value="months"
          @input="readMonths"
        />
        <button
          type="button"
          class="repeat-field-step"
          data-testid="repeat-more"
          :aria-label="t('transaction.repeatMore')"
          @click="months += 1"
        >
          <i class="pi pi-plus" aria-hidden="true"></i>
        </button>
      </div>
      <span :id="`${id}-description`" class="repeat-field-description" aria-live="polite">
        {{ months === 0 ? t('transaction.noRepeat') : durationLabel(t, months) }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { durationLabel } from '../utils/repeatLabel';

defineProps<{ id: string }>();
const months = defineModel<number>({ required: true });
const { t } = useI18n();

function readMonths(event: Event): void {
  const input = event.target as HTMLInputElement;
  const typed = months.value === 0 && event instanceof InputEvent ? event.data : null;
  const digits = (typed ?? input.value).replace(/\D/g, '');
  months.value = Number(digits);
  input.value = String(months.value);
}
</script>

<style scoped>
.repeat-field-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: center;
  gap: 0.75rem;
}

.repeat-field-counter {
  display: grid;
  grid-template-columns: 2.75rem minmax(0, 1fr) 2.75rem;
  gap: 0.35rem;
}

.repeat-field-step {
  display: grid;
  place-items: center;
  min-height: 2.75rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-sm);
  background: var(--t-surface);
  color: var(--t-accent);
  cursor: pointer;
}

.repeat-field-step:disabled {
  color: var(--t-ink-faint);
  cursor: not-allowed;
}

.repeat-field-step:focus-visible {
  outline: 2px solid var(--t-accent);
  outline-offset: 2px;
}

.repeat-field-input {
  padding-inline: 0.25rem;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.repeat-field-description {
  text-align: center;
  font-size: 0.9rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}
</style>
