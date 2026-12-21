<template>
  <div>
    <CheckboxField
      :id="id"
      v-model="onlyThisPayment"
      :label="t('transaction.onlyThisPayment', { date })"
    />
    <p class="transaction-hint">{{ t('transaction.periodicScopeHint') }}</p>
  </div>
</template>

<script setup lang="ts">
import CheckboxField from '@/shared/components/molecules/CheckboxField.vue';
import { useI18n } from 'vue-i18n';

defineProps<{ id: string; date: string }>();
const onlyThisPayment = defineModel<boolean>({ required: true });
const { t } = useI18n();
</script>
