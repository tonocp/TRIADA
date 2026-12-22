<template>
  <div>
    <CheckboxField :id="id" v-model="alsoFollowing" :label="t('transaction.alsoFollowing')" />
    <p class="transaction-hint">{{ t(hintKey, { date }) }}</p>
  </div>
</template>

<script setup lang="ts">
import CheckboxField from '@/shared/components/molecules/CheckboxField.vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{ id: string; action: 'edit' | 'delete'; date: string }>();
const alsoFollowing = defineModel<boolean>({ required: true });
const { t } = useI18n();

const hintKey = computed(
  () => `transaction.${props.action}${alsoFollowing.value ? 'FollowingPayments' : 'OnlyPayment'}`,
);
</script>
