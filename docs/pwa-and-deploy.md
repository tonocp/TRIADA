# PWA y despliegue

## Service Worker

`vite-plugin-pwa` con Workbox (`vite.config.ts`):

- `registerType: 'prompt'`: una versión nueva no se activa sola. `App.vue` usa
  `useRegisterSW()` y, con `needRefresh`, muestra un aviso "Recargar" que llama a
  `updateServiceWorker()`. `clientsClaim` activo, sin `skipWaiting` automático.
- Precarga de `js/css/html/png/svg/fuentes`; `navigateFallback: index.html`.
- Caché en ejecución: navegación `NetworkFirst` (5 s), JS/CSS
  `StaleWhileRevalidate`, imágenes y fuentes `CacheFirst`.
- `manifest: false`: el manifest es el archivo estático
  `public/manifest.webmanifest`.

## Manifest

`standalone`, vertical, fondo y tema `#F2F0EA`, iconos 192/512 (`any maskable`) y
180 para Apple. Atajo "Añadir gasto" → `/month?action=add` (la página Mes abre la
hoja al leer `action=add`; sin año/mes usa el actual). Pendiente: capturas
(`screenshots`) hechas en un dispositivo real.

## Instalación

`createPwaInstall` (`src/shared/composables/usePwaInstall.ts`) se crea en `main.ts`
y se pasa a `App.vue`:

- Navegadores con `beforeinstallprompt`: aviso con botón "Instalar" que abre el
  diálogo nativo (solo desde ese botón).
- Safari en iOS: aviso con instrucciones para "Añadir a pantalla de inicio".
- Cerrar el aviso se recuerda (`triada-pwa-install-dismissed`). Si la BD falla al
  arrancar, la oferta se detiene.

Las metas `apple-mobile-web-app-*` de `index.html` son de la PWA en iOS, no restos
de Capacitor: se mantienen.

## Despliegue

- Sitio estático en Netlify: <https://triada-tcp.netlify.app>.
- Netlify detecta el build de Vite (`dist/`) y pnpm; Node sale de `.nvmrc`.
- Único archivo de despliegue: `public/_redirects` (`/*  /index.html  200`) para el
  fallback de la SPA. Sin `netlify.toml`, sin `_headers` y sin workflow de CI, igual
  que TheGuestList. Añadir cualquiera de ellos sería una desviación deliberada.
- Cada push a `main` publica producción; cada PR genera una preview.
- En local, `pnpm build && pnpm preview` reproduce lo desplegado.

## Offline

No se usan CDNs ni fuentes remotas: Space Grotesk viene de
`@fontsource-variable/space-grotesk` y queda precargada. Cualquier recurso remoto
rompería el uso sin conexión.
