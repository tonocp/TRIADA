<template>
  <div class="budget-hero">
    <div class="budget-hero-head">
      <div class="budget-hero-title">
        <span class="budget-hero-label">{{ label }}</span>
        <span class="budget-hero-income">{{ formatCurrencyValue(income) }}</span>
      </div>
      <div v-if="salary !== undefined" class="budget-hero-sources">
        <button
          id="edit-monthly-income"
          type="button"
          class="budget-hero-source"
          :aria-label="`${t('dashboard.editMonthlyIncome')} (${formatCurrencyValue(salary)})`"
          @click="emit('edit-income')"
        >
          <span class="budget-hero-source-label">{{ t('dashboard.salary') }}</span>
          <strong>{{ formatCurrencyValue(salary) }}</strong>
          <i class="pi pi-pencil" aria-hidden="true"></i>
        </button>
        <button
          v-if="oneOff"
          id="manage-one-off-incomes"
          type="button"
          class="budget-hero-source"
          aria-haspopup="dialog"
          :aria-label="t('oneOffIncome.editList', { total: formatCurrencyValue(oneOff.total) })"
          @click="emit('edit-one-off')"
        >
          <span class="budget-hero-source-label">{{
            t('oneOffIncome.line', { count: oneOff.count })
          }}</span>
          <strong>{{ formatCurrencyValue(oneOff.total) }}</strong>
          <i class="pi pi-pencil" aria-hidden="true"></i>
        </button>
      </div>
    </div>

    <ul v-if="overages.length" class="budget-overages">
      <li v-for="{ group, excess } in overages" :key="group">
        <button type="button" class="budget-overage" @click="focusGroupCard(group)">
          <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
          <span>{{
            t('dashboard.excessAlert', {
              group: t(`groups.${group}`),
              amount: formatCurrencyValue(excess),
            })
          }}</span>
          <i class="pi pi-chevron-down" aria-hidden="true"></i>
        </button>
      </li>
    </ul>

    <TriadaRing
      :buckets="buckets"
      :size="150"
      :caption="ringCaption"
      :value="ringValue"
      :sub="ringSub"
      class="budget-hero-ring"
    />

    <div class="budget-hero-legend">
      <div
        v-for="bucket in buckets"
        :key="`legend-${bucket.group}`"
        class="budget-hero-legend-row"
        :data-group="bucket.group"
      >
        <span class="budget-hero-legend-dot"></span>
        <span class="budget-hero-legend-name">
          {{ t(`groups.${bucket.group}`) }}
          <span v-if="sharePercent" class="budget-hero-legend-pct">
            · {{ sharePercent[bucket.group] }}%
          </span>
        </span>
        <span class="budget-hero-legend-amount">
          {{ formatCurrencyValue(bucket.spent)
          }}<template v-if="showAllocated"> / {{ formatCurrencyValue(bucket.allocated) }}</template>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { groupBalance, groupShares, type GroupType } from '@/domain/entities';
import { useCurrency } from '@/shared/composables/useCurrency';
import { focusGroupCard } from '@/shared/utils/groupCard';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import TriadaRing from './TriadaRing.vue';

interface HeroBucket {
  group: GroupType;
  spent: number;
  allocated: number;
}

const props = defineProps<{
  label: string;
  income: number;
  buckets: HeroBucket[];
  ringCaption: string;
  ringValue: string;
  ringSub?: string;
  showAllocated?: boolean;
  salary?: number;
  oneOff?: { count: number; total: number };
}>();
const emit = defineEmits<{ 'edit-income': []; 'edit-one-off': [] }>();

const { t } = useI18n();
const { formatCurrency: formatCurrencyValue } = useCurrency();

const overages = computed(() =>
  props.buckets.flatMap((bucket) => {
    const { kind, amount } = groupBalance(bucket);
    return kind === 'excess' ? [{ group: bucket.group, excess: amount }] : [];
  }),
);

const sharePercent = computed<Record<GroupType, number> | null>(() => {
  const shares = groupShares(props.buckets);
  if (!shares) {
    return null;
  }
  return {
    needs: Math.round(shares.needs),
    wants: Math.round(shares.wants),
    savings: Math.round(shares.savings),
  };
});
</script>

<style scoped>
.budget-hero {
  background: var(--t-surface);
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-lg);
  box-shadow: var(--t-shadow-hard);
  padding: var(--t-card-pad);
}

.budget-hero-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem 0.5rem;
  margin-bottom: 0.85rem;
}

.budget-hero-title {
  display: grid;
  min-width: 0;
}

.budget-hero-label {
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--t-ink-faint);
}

.budget-hero-income {
  font-size: 1.35rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
}

.budget-hero-sources {
  display: grid;
  grid-template-columns: max-content max-content max-content;
  column-gap: 0.3rem;
}

.budget-hero-source {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  min-height: 1.75rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--t-ink-muted);
  font-family: inherit;
  font-size: 0.8rem;
  text-align: left;
  cursor: pointer;
}

.budget-hero-source strong {
  color: var(--t-ink);
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.budget-hero-source .pi-pencil {
  color: var(--t-accent);
  font-size: 0.8rem;
}

.budget-hero-source:focus-visible {
  outline: 2px solid var(--t-accent);
  outline-offset: 2px;
}

.budget-hero-ring {
  display: block;
  margin: 0 auto 0.4rem;
}

.budget-overages {
  display: grid;
  gap: 0.4rem;
  margin: 0 0 0.85rem;
  padding: 0;
  list-style: none;
}

.budget-overage {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--t-over);
  border-radius: var(--t-r-sm);
  background: color-mix(in srgb, var(--t-over) 12%, var(--t-surface));
  color: var(--t-ink);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
}

.budget-overage span {
  flex: 1;
}

.budget-overage:focus-visible {
  outline: 2px solid var(--t-accent);
  outline-offset: 2px;
}

.budget-hero-legend {
  margin-top: 0.5rem;
}

.budget-hero-legend-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 0.1rem;
  font-size: 0.78rem;
}

.budget-hero-legend-row + .budget-hero-legend-row {
  border-top: 1.5px solid var(--t-hairline);
}

.budget-hero-legend-dot {
  width: 0.6rem;
  height: 0.6rem;
  border: 1.5px solid var(--t-border);
  background: var(--group-color);
  flex-shrink: 0;
}

.budget-hero-legend-name {
  flex: 1;
  font-weight: 600;
}

.budget-hero-legend-pct {
  color: var(--t-ink-faint);
  font-weight: 500;
}

.budget-hero-legend-amount {
  color: var(--t-ink-muted);
  font-variant-numeric: tabular-nums;
}
</style>
