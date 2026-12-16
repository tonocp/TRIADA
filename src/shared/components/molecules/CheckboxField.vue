<template>
  <label class="checkbox-field">
    <Checkbox v-model="checked" binary :input-id="id" />
    <span>{{ label }}</span>
  </label>
</template>

<script setup lang="ts">
import Checkbox from 'primevue/checkbox';

defineProps<{ id: string; label: string }>();
const checked = defineModel<boolean>({ required: true });
</script>

<style scoped>
.checkbox-field {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.75rem;
  font-size: 0.85rem;
  font-weight: 600;
}
</style>
