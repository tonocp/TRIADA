<template>
  <nav class="bottom-nav" :aria-label="t('nav.label')">
    <RouterLink :to="{ name: 'year' }" class="bottom-nav-item">
      <i class="pi pi-calendar" aria-hidden="true"></i>
      <span>{{ t('nav.year') }}</span>
    </RouterLink>

    <RouterLink :to="{ name: 'month' }" class="bottom-nav-item">
      <i class="pi pi-wallet" aria-hidden="true"></i>
      <span>{{ t('nav.month') }}</span>
    </RouterLink>

    <div class="bottom-nav-fab-cell">
      <button
        id="bottom-nav-add"
        type="button"
        class="bottom-nav-fab"
        :aria-label="t('nav.addMovement')"
        aria-haspopup="menu"
        :aria-expanded="addMenuOpen"
        aria-controls="bottom-nav-add-menu"
        @click="addMenu?.toggle($event)"
      >
        <i class="pi pi-plus" aria-hidden="true"></i>
      </button>
      <Menu
        id="bottom-nav-add-menu"
        ref="addMenu"
        append-to="self"
        class="bottom-nav-add-menu"
        :model="addActions"
        :aria-label="t('nav.addMovement')"
        popup
        @show="addMenuOpen = true"
        @hide="addMenuOpen = false"
      />
    </div>

    <RouterLink :to="{ name: 'settings' }" class="bottom-nav-item">
      <i class="pi pi-cog" aria-hidden="true"></i>
      <span>{{ t('nav.settings') }}</span>
    </RouterLink>
  </nav>
</template>

<script setup lang="ts">
import { currentPeriod } from '@/shared/utils/period';
import Menu from 'primevue/menu';
import { computed, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const addMenu = useTemplateRef('addMenu');
const addMenuOpen = ref(false);
const addActions = computed(() => [
  { label: t('dashboard.addExpense'), icon: 'pi pi-minus', command: () => goAdd('add') },
  { label: t('oneOffIncome.add'), icon: 'pi pi-plus', command: () => goAdd('add-income') },
]);

function targetPeriod(): { year: string; month: string } {
  if (
    route.name === 'month' &&
    typeof route.query.year === 'string' &&
    typeof route.query.month === 'string'
  ) {
    return { year: route.query.year, month: route.query.month };
  }

  const { year, month } = currentPeriod();
  return { year: String(year), month: String(month) };
}

function goAdd(action: 'add' | 'add-income'): void {
  void router.push({ name: 'month', query: { ...targetPeriod(), action } });
}
</script>

<style scoped>
.bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  display: flex;
  align-items: stretch;
  padding: 0.5rem 0.75rem calc(0.5rem + env(safe-area-inset-bottom));
  background: var(--t-surface);
  border-top: 1.5px solid var(--t-border);
}

.bottom-nav > * {
  flex: 1 1 0;
  min-width: 0;
}

.bottom-nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.2rem;
  padding: 0.4rem 0;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--t-ink-faint);
  text-decoration: none;
}

.bottom-nav-item .pi {
  font-size: 1.15rem;
}

.bottom-nav-item.router-link-active {
  color: var(--t-accent);
}

.bottom-nav-fab-cell {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}

.bottom-nav-fab-cell :deep(.bottom-nav-add-menu) {
  /* The third of four equal cells has 3/8 of the viewport to its right. */
  width: min(16rem, calc(75vw - 1rem));
  min-width: 0;
  top: auto !important;
  bottom: calc(100% + 1rem);
  left: 50% !important;
  transform: translateX(-50%);
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-lg);
  background: var(--t-surface);
  box-shadow: var(--t-shadow-hard-sm);
}

.bottom-nav-fab-cell :deep(.p-menu-item-link) {
  min-height: 2.75rem;
  font-weight: 600;
}

.bottom-nav-fab-cell :deep(.p-menu-item-icon) {
  color: var(--t-accent);
}

.bottom-nav-fab {
  width: 3.4rem;
  height: 3.4rem;
  border-radius: var(--t-r-lg);
  border: 1.5px solid var(--t-border);
  background: var(--t-accent);
  color: var(--t-accent-contrast);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: var(--t-shadow-hard);
  cursor: pointer;
  transform: translateY(-0.5rem);
}

.bottom-nav-fab .pi {
  font-size: 1.4rem;
}
</style>
