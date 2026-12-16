<template>
  <BottomSheet
    id="monthly-movements-sheet"
    v-model:visible="visible"
    aria-labelledby="monthly-movements-title"
    @after-hide="openSelectedAction"
  >
    <section class="monthly-movements">
      <header class="monthly-movements-header">
        <h2 id="monthly-movements-title">{{ t('transaction.monthlyMovements') }}</h2>
        <button
          type="button"
          class="monthly-movements-close"
          :aria-label="t('common.close')"
          @click="visible = false"
        >
          <i class="pi pi-times" aria-hidden="true"></i>
        </button>
      </header>
      <div class="monthly-movements-actions">
        <button type="button" class="monthly-movements-action" @click="selectAction('income')">
          <i class="pi pi-pencil monthly-movements-icon" aria-hidden="true"></i>
          <span class="monthly-movements-text">
            <strong>{{ t('dashboard.editMonthlyIncome') }}</strong>
            <span class="monthly-movements-amount">{{ monthlyIncome }}</span>
          </span>
          <i class="pi pi-chevron-right" aria-hidden="true"></i>
        </button>
        <button type="button" class="monthly-movements-action" @click="selectAction('expenses')">
          <i class="pi pi-list monthly-movements-icon" aria-hidden="true"></i>
          <strong>{{ t('transaction.viewRecurringExpenses') }}</strong>
          <i class="pi pi-chevron-right" aria-hidden="true"></i>
        </button>
      </div>
    </section>
  </BottomSheet>
</template>

<script setup lang="ts">
import BottomSheet from '@/shared/components/molecules/BottomSheet.vue';
import { useI18n } from 'vue-i18n';

export type MonthlyMovement = 'income' | 'expenses';

const visible = defineModel<boolean>('visible', { required: true });
defineProps<{ monthlyIncome: string }>();
const emit = defineEmits<{ select: [action: MonthlyMovement] }>();
const { t } = useI18n();
let selectedAction: MonthlyMovement | undefined;

function selectAction(action: MonthlyMovement): void {
  selectedAction = action;
  visible.value = false;
}

function openSelectedAction(): void {
  const action = selectedAction;
  selectedAction = undefined;
  if (action) emit('select', action);
}
</script>

<style scoped>
.monthly-movements {
  display: grid;
  gap: 0.75rem;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 0.65rem 1rem calc(1.25rem + env(safe-area-inset-bottom));
}

.monthly-movements-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.monthly-movements-header h2 {
  margin: 0;
  font-size: 1.15rem;
}

.monthly-movements-close,
.monthly-movements-action {
  font: inherit;
  cursor: pointer;
}

.monthly-movements-close {
  flex: none;
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border: 0;
  border-radius: var(--t-r-sm);
  background: transparent;
  color: var(--t-ink-muted);
}

.monthly-movements-actions,
.monthly-movements-text {
  display: grid;
  min-width: 0;
}

.monthly-movements-actions {
  gap: 0.65rem;
}

.monthly-movements-action {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.7rem;
  min-height: 3.5rem;
  padding: 0.6rem 0.75rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-md);
  background: var(--t-surface);
  color: inherit;
  text-align: start;
}

.monthly-movements-action:hover,
.monthly-movements-close:hover {
  background: var(--t-needs-tint);
}

.monthly-movements-icon {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: var(--t-r-sm);
  background: var(--t-needs-tint);
  color: var(--t-accent);
}

.monthly-movements-amount,
.monthly-movements-action .pi-chevron-right {
  color: var(--t-ink-muted);
  font-size: 0.85rem;
}
</style>
