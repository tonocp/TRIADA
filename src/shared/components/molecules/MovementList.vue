<template>
  <ul class="movement-list" :data-testid="testIds.list">
    <li v-for="item in items" :key="item.id" class="movement-row" :data-testid="testIds.row">
      <div class="movement-details">
        <strong class="movement-title">{{ item.title }}</strong>
        <span class="movement-meta"
          ><span class="movement-amount">{{ formatCurrency(item.amount) }}</span> ·
          <span class="movement-detail">{{ item.detail }}</span></span
        >
        <div v-if="item.tags?.length" class="movement-tags">
          <span
            v-for="tag in item.tags"
            :key="tag.label"
            class="movement-tag"
            :data-tone="tag.tone"
            >{{ tag.label }}</span
          >
        </div>
      </div>
      <div class="movement-actions">
        <Button
          icon="pi pi-pencil"
          text
          rounded
          severity="secondary"
          :aria-label="editLabel(item)"
          :data-testid="testIds.edit"
          @click="emit('edit', item.source)"
        />
        <Button
          icon="pi pi-trash"
          text
          rounded
          severity="danger"
          :aria-label="deleteLabel(item)"
          :data-testid="testIds.delete"
          @click="emit('delete', item.source)"
        />
      </div>
    </li>
  </ul>
</template>

<script lang="ts">
export interface MovementItem<T> {
  id: string;
  source: T;
  title: string;
  amount: number;
  detail: string;
  tags?: { label: string; tone: 'category' | 'repeat' }[];
}
</script>

<script setup lang="ts" generic="T">
import { useCurrency } from '@/shared/composables/useCurrency';
import Button from 'primevue/button';

defineProps<{
  items: MovementItem<T>[];
  editLabel: (item: MovementItem<T>) => string;
  deleteLabel: (item: MovementItem<T>) => string;
  testIds: { list?: string; row: string; edit: string; delete: string };
}>();
const emit = defineEmits<{ edit: [source: T]; delete: [source: T] }>();
const { formatCurrency } = useCurrency();
</script>

<style scoped>
.movement-list {
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-md);
  background: var(--t-surface);
  box-shadow: var(--t-shadow-hard-sm);
  overflow: hidden;
}

.movement-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 0.5rem 0.6rem var(--t-card-pad);
}

.movement-row + .movement-row {
  border-top: 1.5px solid var(--t-hairline);
}

.movement-details {
  display: grid;
  gap: 0.15rem;
  overflow-wrap: anywhere;
}

.movement-meta {
  color: var(--t-ink-muted);
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.movement-amount {
  color: var(--t-ink);
}

.movement-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-top: 0.15rem;
}

.movement-tag {
  padding: 0.1rem 0.45rem;
  border-radius: var(--t-r-sm);
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 1.3;
}

.movement-tag[data-tone='category'] {
  border: 1px solid var(--p-primary-200);
  background: var(--p-primary-50);
  color: var(--p-primary-700);
}

.movement-tag[data-tone='repeat'] {
  border: 1px solid var(--t-hairline);
  background: var(--t-bg);
  color: var(--t-ink-muted);
}

.movement-actions {
  display: flex;
  align-items: center;
}

.movement-actions .p-button {
  width: 2.75rem;
  height: 2.75rem;
}
</style>
