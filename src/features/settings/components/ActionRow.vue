<template>
  <button type="button" class="action-row" :class="{ 'action-row--danger': danger }">
    <i class="pi action-row-icon" :class="icon" aria-hidden="true"></i>
    <span class="action-row-text">
      <strong>{{ label }}</strong>
      <span class="action-row-hint">{{ hint }}</span>
    </span>
    <i class="pi pi-chevron-right action-row-chevron" aria-hidden="true"></i>
  </button>
</template>

<script setup lang="ts">
defineProps<{ icon: string; label: string; hint: string; danger?: boolean }>();
</script>

<style scoped>
.action-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 3.5rem;
  padding: 0.75rem 1rem;
  border: 0;
  background: transparent;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.action-row:hover {
  background: var(--t-needs-tint);
}

.action-row:focus-visible {
  outline: 2px solid var(--t-accent);
  outline-offset: -4px;
  border-radius: var(--t-r-md);
}

.action-row-icon {
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-sm);
  background: var(--t-needs-tint);
  color: var(--t-accent);
}

.action-row-text {
  display: grid;
  gap: 0.1rem;
}

.action-row-hint {
  color: var(--t-ink-muted);
  font-size: 0.8rem;
}

.action-row-chevron {
  color: var(--t-ink-faint);
  font-size: 0.8rem;
}

.action-row--danger strong,
.action-row--danger .action-row-icon {
  color: var(--t-over-strong);
}

.action-row--danger .action-row-icon,
.action-row--danger:hover {
  background: var(--t-wants-tint);
}
</style>
