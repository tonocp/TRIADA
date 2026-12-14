<template>
  <Dialog
    v-model:visible="visible"
    class="transaction-sheet"
    position="bottom"
    modal
    :aria-labelledby="`${amountId}-sheet-title`"
    :draggable="false"
    :closable="false"
    :close-on-escape="!busy"
    :dismissable-mask="!busy"
    :pt="{ root: { style: { margin: 0 } } }"
    @show="focusAmount"
  >
    <template #container>
      <form class="transaction-sheet-form" @submit.prevent="submit">
        <header class="transaction-sheet-head">
          <h2 :id="`${amountId}-sheet-title`">{{ title }}</h2>
          <span v-if="monthLabel">{{ monthLabel }}</span>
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
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { useCurrency } from '@/shared/composables/useCurrency';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import { nextTick, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{
  title: string;
  monthLabel?: string;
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
:global(.transaction-sheet.p-dialog) {
  width: 100%;
  max-width: 100%;
  max-height: 92dvh;
  border: 1.5px solid var(--t-border);
  border-bottom: none;
  border-radius: var(--t-r-lg) var(--t-r-lg) 0 0;
  box-shadow: var(--t-shadow-hard);
}
:global(.p-dialog-bottom .transaction-sheet.p-dialog-enter-active) {
  transition: none;
  animation: transaction-sheet-slide-in 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
:global(.p-dialog-bottom .transaction-sheet.p-dialog-leave-active) {
  transition: none;
  animation: transaction-sheet-slide-out 200ms ease-in both;
}
:global(.p-dialog-bottom .transaction-sheet.p-dialog-enter-from),
:global(.p-dialog-bottom .transaction-sheet.p-dialog-leave-to) {
  transform: none;
  opacity: 1;
}
@media (prefers-reduced-motion: reduce) {
  :global(.p-dialog-bottom .transaction-sheet.p-dialog-enter-active),
  :global(.p-dialog-bottom .transaction-sheet.p-dialog-leave-active) {
    animation: none;
  }
}
@keyframes transaction-sheet-slide-in {
  from {
    transform: translateY(100%);
  }
  to {
    transform: translateY(0);
  }
}
@keyframes transaction-sheet-slide-out {
  from {
    transform: translateY(0);
  }
  to {
    transform: translateY(100%);
  }
}
.transaction-sheet-form {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  color: var(--t-ink);
  background: var(--t-surface);
  font-family: var(--t-font);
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
.transaction-sheet-head span,
.transaction-sheet-form :deep(.transaction-label) {
  color: var(--t-ink-muted);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.transaction-sheet-form :deep(.transaction-field) {
  display: grid;
  gap: 0.35rem;
  min-width: 0;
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
.transaction-sheet-form :deep(.transaction-input) {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 2.75rem;
  padding: 0.5rem 0.8rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-sm);
  background: var(--t-surface);
  color: inherit;
  font: inherit;
}
.transaction-amount:focus-within,
.transaction-sheet-form :deep(.transaction-input:focus-visible) {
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
