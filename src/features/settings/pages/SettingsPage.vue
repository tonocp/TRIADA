<template>
  <div class="page-container">
    <h1 class="settings-title">{{ t('settings.title') }}</h1>

    <section class="settings-section">
      <h2 class="settings-heading">{{ t('settings.general') }}</h2>
      <div class="settings-card">
        <div class="form-group">
          <label for="settings-language">{{ t('settings.language') }}</label>
          <select id="settings-language" v-model="selectedLocale" class="settings-select">
            <option v-for="lang in supportedLocales" :key="lang.code" :value="lang.code">
              {{ lang.name }}
            </option>
          </select>
        </div>
        <div class="form-group">
          <label for="settings-currency">{{ t('settings.currency') }}</label>
          <select id="settings-currency" v-model="selectedCurrency" class="settings-select">
            <option v-for="curr in supportedCurrencies" :key="curr.code" :value="curr.code">
              {{ curr.symbol }} - {{ curr.name }}
            </option>
          </select>
        </div>
      </div>
    </section>

    <section class="settings-section">
      <h2 class="settings-heading">{{ t('settings.budgetSplit') }}</h2>
      <div class="settings-card">
        <BudgetSplitEditor v-model="splitDraft" />
        <p v-if="budgetYear" class="help-text">
          {{ t('settings.budgetSplitScope', { year: budgetYear.year }) }}
        </p>
        <Button
          id="settings-split-save"
          :label="t('common.save')"
          icon="pi pi-check"
          class="settings-split-save"
          :disabled="!canSaveSplit"
          @click="saveSplit"
        />
      </div>
    </section>

    <section class="settings-section">
      <h2 class="settings-heading">{{ t('settings.data') }}</h2>
      <div class="settings-card settings-card--rows">
        <p class="settings-backup" :class="{ 'settings-backup--stale': backupStale }">
          <i
            class="pi"
            :class="backupStale ? 'pi-exclamation-triangle' : 'pi-check-circle'"
            aria-hidden="true"
          ></i>
          {{ lastBackupLabel }}
        </p>
        <ActionRow
          id="settings-export"
          icon="pi-download"
          :label="t('dashboard.exportDatabase')"
          :hint="t('settings.exportHint')"
          @click="runExport"
        />
        <ActionRow
          id="settings-import"
          icon="pi-upload"
          :label="t('dashboard.importDatabase')"
          :hint="t('settings.importHint')"
          @click="openImportPicker"
        />
        <input
          ref="importFileInput"
          type="file"
          accept="application/json,.json"
          class="visually-hidden"
          tabindex="-1"
          aria-hidden="true"
          @change="onImportFileSelected"
        />
      </div>
    </section>

    <section class="settings-section">
      <h2 class="settings-heading">{{ t('settings.startOver') }}</h2>
      <div class="settings-card settings-card--rows">
        <ActionRow
          id="settings-clear"
          icon="pi-trash"
          danger
          :label="t('settings.clearData')"
          :hint="t('settings.clearDataHint')"
          @click="showClearConfirm = true"
        />
      </div>
    </section>

    <p class="settings-about">{{ t('settings.about') }}</p>

    <Dialog
      v-model:visible="showImportConfirm"
      modal
      :header="t('dashboard.importDatabase')"
      :draggable="false"
      :style="{ width: '90vw' }"
    >
      <p>{{ t('dashboard.databaseImportConfirm') }}</p>
      <template #footer>
        <Button :label="t('common.cancel')" severity="secondary" @click="cancelImport" />
        <Button
          id="settings-import-confirm"
          :label="t('common.confirm')"
          severity="danger"
          @click="confirmImport"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="showClearConfirm"
      modal
      :header="t('settings.clearData')"
      :draggable="false"
      :closable="!isClearing"
      :close-on-escape="!isClearing"
      :style="{ width: '90vw' }"
    >
      <p>{{ t('settings.clearDataConfirm') }}</p>
      <Button
        id="settings-clear-backup"
        class="settings-clear-backup"
        :label="t('settings.backupFirst')"
        icon="pi pi-download"
        severity="secondary"
        outlined
        :disabled="isClearing"
        @click="runExport"
      />
      <template #footer>
        <Button
          :label="t('common.cancel')"
          severity="secondary"
          :disabled="isClearing"
          @click="showClearConfirm = false"
        />
        <Button
          id="settings-clear-confirm"
          :label="t('settings.clearDataSubmit')"
          severity="danger"
          :loading="isClearing"
          @click="confirmClear"
        />
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { getActiveBudgetYear, updateBudgetSplitForYear } from '@/data/repositories';
import {
  DEFAULT_GROUP_SPLIT,
  GROUP_ORDER,
  isValidBudgetSplit,
  type BudgetSplit,
  type BudgetYear,
} from '@/domain/entities';
import { Button } from '@/shared/components/atoms';
import { BudgetSplitEditor } from '@/shared/components/molecules';
import { useBackupReminder } from '@/shared/composables/useBackupReminder';
import { useCurrency, type SupportedCurrency } from '@/shared/composables/useCurrency';
import { useDatabaseBackup } from '@/shared/composables/useDatabaseBackup';
import { getLocale, setLocale, supportedLocales, type SupportedLocale } from '@/shared/i18n';
import { formatDaysAgo } from '@/shared/utils/daysAgo';
import Dialog from 'primevue/dialog';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import ActionRow from '../components/ActionRow.vue';

const router = useRouter();
const toast = useToast();
const { t, locale } = useI18n();
const { lastBackupAt, backupStale } = useBackupReminder();
const { currency, setCurrency, supportedCurrencies } = useCurrency();
const { exportBackup, importBackup, clearData } = useDatabaseBackup();

const selectedLocale = ref<SupportedLocale>(getLocale());
const selectedCurrency = ref<SupportedCurrency>(currency.value);
const importFileInput = ref<HTMLInputElement | null>(null);
const showImportConfirm = ref(false);
const showClearConfirm = ref(false);
const isClearing = ref(false);
const pendingImportFile = ref<File | null>(null);

const budgetYear = ref<BudgetYear | null>(null);
const splitDraft = ref<BudgetSplit>({ ...DEFAULT_GROUP_SPLIT });
const isSavingSplit = ref(false);

const lastBackupLabel = computed(() =>
  lastBackupAt.value === null
    ? t('settings.noBackup')
    : t('settings.lastBackup', { when: formatDaysAgo(lastBackupAt.value, locale.value) }),
);

const splitChanged = computed(
  () =>
    !!budgetYear.value &&
    GROUP_ORDER.some((group) => splitDraft.value[group] !== budgetYear.value?.split[group]),
);
const canSaveSplit = computed(
  () => splitChanged.value && isValidBudgetSplit(splitDraft.value) && !isSavingSplit.value,
);

onMounted(async () => {
  budgetYear.value = await getActiveBudgetYear();
  if (budgetYear.value) {
    splitDraft.value = { ...budgetYear.value.split };
  }
});

async function saveSplit(): Promise<void> {
  if (!budgetYear.value || !canSaveSplit.value) {
    return;
  }

  isSavingSplit.value = true;
  try {
    await updateBudgetSplitForYear({
      budgetYearId: budgetYear.value.id,
      split: splitDraft.value,
    });
    budgetYear.value.split = { ...splitDraft.value };
    toast.add({
      severity: 'success',
      summary: t('settings.budgetSplitUpdated'),
      life: 3000,
    });
  } catch (error) {
    console.error('Failed to update budget split', { error });
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('settings.budgetSplitError'),
      life: 3000,
    });
  } finally {
    isSavingSplit.value = false;
  }
}

watch(selectedLocale, (next) => {
  setLocale(next);
});

watch(selectedCurrency, (next) => {
  setCurrency(next);
});

async function runExport(): Promise<void> {
  const result = await exportBackup();
  if (result.status === 'cancelled') {
    return;
  }
  if (result.status === 'error') {
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('dashboard.databaseExportError'),
      life: 3000,
    });
    return;
  }
  toast.add({
    severity: 'success',
    summary: t('dashboard.databaseExported'),
    detail:
      result.via === 'shared'
        ? t('dashboard.databaseExportedShared', { fileName: result.fileName })
        : undefined,
    life: 3000,
  });
}

function openImportPicker(): void {
  importFileInput.value?.click();
}

function resetImportInput(): void {
  if (importFileInput.value) {
    importFileInput.value.value = '';
  }
}

function onImportFileSelected(event: Event): void {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];

  if (!file) {
    resetImportInput();
    return;
  }

  pendingImportFile.value = file;
  showImportConfirm.value = true;
}

function cancelImport(): void {
  showImportConfirm.value = false;
  pendingImportFile.value = null;
  resetImportInput();
}

async function confirmImport(): Promise<void> {
  const file = pendingImportFile.value;
  showImportConfirm.value = false;

  if (!file) {
    return;
  }

  const result = await importBackup(file);
  pendingImportFile.value = null;
  resetImportInput();

  if (result.status === 'error') {
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('dashboard.databaseImportErrorWithReason', { reason: result.reason }),
      life: 5000,
    });
    return;
  }

  toast.add({ severity: 'success', summary: t('dashboard.databaseImported'), life: 3000 });
  void router.push({ name: 'year' });
}

async function confirmClear(): Promise<void> {
  isClearing.value = true;
  const result = await clearData();
  isClearing.value = false;

  if (result.status === 'error') {
    toast.add({
      severity: 'error',
      summary: t('setup.error'),
      detail: t('settings.clearDataError'),
      life: 3000,
    });
    return;
  }

  showClearConfirm.value = false;
  toast.add({ severity: 'success', summary: t('settings.dataCleared'), life: 3000 });
  void router.replace({ name: 'setup' });
}
</script>

<style scoped>
.settings-title {
  font-size: 1.5rem;
  font-weight: 700;
  margin-bottom: 1.25rem;
}

.settings-section {
  margin-bottom: 1.5rem;
}

.settings-heading {
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--t-ink-faint);
  margin: 0 0.25rem 0.5rem;
}

.form-group {
  margin-bottom: 1.25rem;
}

.form-group:last-child {
  margin-bottom: 0;
}

.form-group label {
  display: block;
  font-weight: 600;
  margin-bottom: 0.5rem;
}

.settings-select {
  width: 100%;
  padding: 0.6rem;
  border-radius: var(--t-r-sm);
  border: 1.5px solid var(--t-border);
  background: var(--t-surface);
  color: var(--t-ink);
  font: inherit;
}

.settings-split-save {
  margin-top: 0.85rem;
}

.settings-card {
  padding: 1rem;
  border: 1.5px solid var(--t-border);
  border-radius: var(--t-r-md);
  background: var(--t-surface);
  box-shadow: var(--t-shadow-hard-sm);
}

.settings-card--rows {
  padding: 0;
  overflow: hidden;
}

.settings-card--rows > * + .action-row {
  border-top: 1px solid var(--t-hairline);
}

.settings-backup {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  font-size: 0.85rem;
  font-weight: 600;
}

.settings-backup .pi {
  color: var(--t-ok);
}

.settings-backup--stale {
  background: var(--t-wants-tint);
}

.settings-backup--stale .pi {
  color: var(--t-over-strong);
}

.settings-clear-backup {
  width: 100%;
  margin-top: 1rem;
}

.help-text {
  font-size: 0.8rem;
  color: var(--t-ink-muted);
  margin: 0.25rem 0 0;
}

.settings-about {
  text-align: center;
  font-size: 0.8rem;
  color: var(--t-ink-faint);
  margin-top: 0.5rem;
}
</style>
