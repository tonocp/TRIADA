<template>
  <ul class="series-list">
    <li v-for="item in items" :key="item.id" class="series-item" :data-testid="`${kind}-expense`">
      <div class="series-item-details">
        <slot :item="item" />
      </div>
      <div class="series-item-actions">
        <Button
          icon="pi pi-pencil"
          text
          rounded
          severity="secondary"
          :aria-label="t('dashboard.editExpense')"
          :data-testid="`edit-${kind}-expense`"
          @click="emit('edit', item)"
        />
        <Button
          icon="pi pi-trash"
          text
          rounded
          severity="danger"
          :aria-label="t('transaction.endRecurringExpense')"
          :data-testid="`end-${kind}-expense`"
          @click="emit('end', item)"
        />
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts" generic="T extends { id: string }">
import Button from 'primevue/button';
import { useI18n } from 'vue-i18n';

defineProps<{ items: T[]; kind: 'recurring' | 'periodic' }>();
const emit = defineEmits<{ edit: [item: T]; end: [item: T] }>();
defineSlots<{ default(props: { item: T }): unknown }>();
const { t } = useI18n();
</script>

<style scoped>
.series-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 0.75rem;
}

.series-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  padding: 0.875rem;
  border: 1px solid var(--p-input-border-color);
  border-radius: 10px;
  background: var(--p-content-background);
}

.series-item-details {
  display: grid;
  gap: 0.15rem;
  overflow-wrap: anywhere;
}

.series-item-details :slotted(span) {
  color: var(--p-text-muted-color);
  font-variant-numeric: tabular-nums;
}

.series-item-actions {
  display: flex;
  align-items: center;
  gap: 0.125rem;
}

.series-item-actions .p-button {
  width: 2.75rem;
  height: 2.75rem;
}
</style>
