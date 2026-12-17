<template>
  <div class="status-bar-backdrop" aria-hidden="true"></div>
  <div class="app-shell" :class="{ 'app-shell--nav': showNav }">
    <AppBanner
      v-if="!needRefresh && offer"
      class="app-install"
      :message="t(offer === 'native' ? 'pwa.installAvailable' : 'pwa.installInSafari')"
      :action-label="offer === 'native' ? t('pwa.install') : undefined"
      :dismiss-label="t('common.close')"
      dismissible
      @action="promptInstall"
      @dismiss="dismiss"
    />
    <RouterView v-slot="{ Component }">
      <Transition name="page" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>
  </div>
  <BottomNav v-if="showNav" />

  <div v-if="needRefresh" class="app-update" :class="{ 'app-update--nav': showNav }">
    <AppBanner
      :message="t('pwa.updateAvailable')"
      :action-label="t('pwa.reload')"
      @action="updateServiceWorker()"
    />
  </div>

  <Toast />
</template>

<script setup lang="ts">
import { AppBanner, BottomNav } from '@/shared/components/molecules';
import type { PwaInstall } from '@/shared/composables/usePwaInstall';
import Toast from 'primevue/toast';
import { useRegisterSW } from 'virtual:pwa-register/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterView, useRoute } from 'vue-router';

const route = useRoute();
const { t } = useI18n();
const showNav = computed(() => route.meta.app === true);

const { install } = defineProps<{ install: PwaInstall }>();
const { offer, promptInstall, dismiss } = install;
const { needRefresh, updateServiceWorker } = useRegisterSW();
</script>

<style>
.page-enter-active,
.page-leave-active {
  transition: opacity 0.12s ease;
}

.page-enter-from,
.page-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .page-enter-active,
  .page-leave-active {
    transition: none;
  }
}
</style>

<style scoped>
.status-bar-backdrop {
  position: fixed;
  inset: 0 0 auto;
  z-index: 20;
  height: var(--t-safe-top);
  background: var(--t-bg);
}

.app-shell {
  padding-bottom: var(--t-safe-bottom);
}

.app-shell--nav {
  padding-bottom: calc(var(--t-nav-height) + var(--t-safe-bottom));
}

.app-install {
  margin: 0.75rem max(0.75rem, var(--t-safe-right)) 0 max(0.75rem, var(--t-safe-left));
}

.app-update {
  position: fixed;
  left: 0.75rem;
  right: 0.75rem;
  bottom: calc(0.75rem + var(--t-safe-bottom));
  z-index: 19;
}

.app-update--nav {
  bottom: calc(var(--t-nav-height) + 0.25rem + var(--t-safe-bottom));
}
</style>
