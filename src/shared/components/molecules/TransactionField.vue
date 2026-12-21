<template>
  <div class="transaction-field">
    <label class="transaction-label" :for="id">
      {{ label }}
      <span v-if="hint" class="transaction-field-hint">· {{ hint }}</span>
    </label>
    <input :id="id" v-model="value" class="transaction-input" v-bind="$attrs" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ inheritAttrs: false });
defineProps<{ id: string; label: string; hint?: string }>();
const value = defineModel<string | number>({ required: true });
</script>

<style scoped>
.transaction-field-hint {
  font-weight: 600;
  text-transform: none;
  letter-spacing: 0;
}

.transaction-input[type='date'] {
  -webkit-appearance: none;
  appearance: none;
  display: block;
  max-inline-size: 100%;
  block-size: 2.75rem;
}

.transaction-input[type='date']::-webkit-date-and-time-value {
  margin: 0;
  min-inline-size: 0;
  text-align: start;
}
</style>
