<template>
  <Dialog
    v-model:visible="visible"
    class="bottom-sheet"
    position="bottom"
    modal
    :draggable="false"
    :closable="false"
    :close-on-escape="!busy"
    :dismissable-mask="!busy"
    :pt="{ root: { style: { margin: 0 } } }"
  >
    <template #container>
      <slot />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import Dialog from 'primevue/dialog';

defineProps<{ busy?: boolean }>();
const visible = defineModel<boolean>('visible', { required: true });
</script>

<style>
.bottom-sheet.p-dialog {
  width: 100%;
  max-width: 100%;
  max-height: 92dvh;
  border: 1.5px solid var(--t-border);
  border-bottom: none;
  border-radius: var(--t-r-lg) var(--t-r-lg) 0 0;
  box-shadow: var(--t-shadow-hard);
  overflow: hidden;
  background: var(--t-surface);
  color: var(--t-ink);
  font-family: var(--t-font);
}
.p-dialog-bottom .bottom-sheet.p-dialog-enter-active {
  transition: none;
  animation: bottom-sheet-slide-in 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.p-dialog-bottom .bottom-sheet.p-dialog-leave-active {
  transition: none;
  animation: bottom-sheet-slide-out 200ms ease-in both;
}
.p-dialog-bottom .bottom-sheet.p-dialog-enter-from,
.p-dialog-bottom .bottom-sheet.p-dialog-leave-to {
  transform: none;
  opacity: 1;
}
@media (prefers-reduced-motion: reduce) {
  .p-dialog-bottom .bottom-sheet.p-dialog-enter-active,
  .p-dialog-bottom .bottom-sheet.p-dialog-leave-active {
    animation: none;
  }
}
@keyframes bottom-sheet-slide-in {
  from {
    transform: translateY(100%);
  }
  to {
    transform: translateY(0);
  }
}
@keyframes bottom-sheet-slide-out {
  from {
    transform: translateY(0);
  }
  to {
    transform: translateY(100%);
  }
}
</style>
