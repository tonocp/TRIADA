<template>
  <BottomSheet
    v-model:visible="visible"
    class="transaction-sheet"
    :aria-labelledby="`${amountId}-sheet-title`"
    :busy="busy"
    @show="focusAmount"
  >
    <form class="transaction-sheet-form" @submit.prevent="submit">
      <header class="transaction-sheet-head">
        <h2 :id="`${amountId}-sheet-title`">{{ title }}</h2>
        <span>{{ monthLabel }}</span>
      </header>
      <div class="transaction-sheet-fields">
        <div class="transaction-field">
          <label class="transaction-label" :for="amountId">{{ t('transaction.amount') }}</label>
          <div class="transaction-amount">
            <input
              :id="amountId"
              ref="amountInput"
              v-model="amount"
              inputmode="decimal"
              :placeholder="t('setup.incomePlaceholder')"
            />
            <span>{{ currencyInfo.symbol }}</span>
          </div>
        </div>
        <slot />
      </div>
      <footer class="transaction-sheet-footer">
        <Button
          :label="t('common.cancel')"
          severity="secondary"
          :disabled="busy"
          @click="visible = false"
        />
        <Button
          :id="submitId"
          :label="submitLabel"
          icon="pi pi-check"
          :disabled="!canSubmit || busy"
          :loading="busy"
          :pt="{ root: { type: 'submit', 'data-testid': submitId } }"
        />
      </footer>
    </form>
  </BottomSheet>
</template>

<script setup lang="ts">
import { useCurrency } from '@/shared/composables/useCurrency';
import Button from 'primevue/button';
import { nextTick, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import BottomSheet from './BottomSheet.vue';

const props = defineProps<{
  title: string;
  monthLabel: string;
  amountId: string;
  submitId: string;
  submitLabel: string;
  canSubmit: boolean;
  busy?: boolean;
}>();
const visible = defineModel<boolean>('visible', { required: true });
const amount = defineModel<string>('amount', { required: true });
const emit = defineEmits<{ submit: [] }>();
const { t } = useI18n();
const { currencyInfo } = useCurrency();
const amountInput = useTemplateRef('amountInput');

function focusAmount(): void {
  void nextTick(() => amountInput.value?.focus({ preventScroll: true }));
}

function submit(): void {
  if (props.canSubmit && !props.busy) emit('submit');
}
</script>

<style scoped>
.transaction-sheet-form {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.transaction-sheet-head {
  flex: none;
  padding: 1rem 1rem 0.5rem;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.25rem 0.75rem;
}
.transaction-sheet-fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.65rem;
  min-height: 0;
  overflow: hidden auto;
  overscroll-behavior: contain;
  padding: 0.25rem 1rem 0.75rem;
}
.transaction-sheet-head h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.transaction-sheet-head span {
  color: var(--t-ink-muted);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.transaction-amount {
  display: flex;
  align-items: baseline;
  gap: 0.4rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-md);
  box-shadow: var(--t-shadow-hard-sm);
  padding: 0.5rem 0.9rem;
}
.transaction-amount input {
  flex: 1 1 0;
  width: 0;
  min-width: 0;
  border: 0;
  outline: none;
  padding: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 1.9rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}
.transaction-amount span {
  color: var(--t-ink-muted);
  font-size: 1.25rem;
  font-weight: 700;
}
.transaction-amount:focus-within {
  outline: 2px solid var(--t-accent);
  outline-offset: 2px;
}
.transaction-sheet-footer {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1rem calc(1.25rem + env(safe-area-inset-bottom));
  border-top: 1px solid var(--t-hairline);
}
</style>
