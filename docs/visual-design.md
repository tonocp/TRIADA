# Diseño visual

## Dirección

Híbrido "B+C", cerrado en el rediseño de septiembre de 2026:

- **Superficie neo-brutalista**: papel `#F2F0EA`, borde de tinta de 1,5 px, sombra
  dura desplazada (`4px 4px 0`), Space Grotesk, etiquetas en mayúsculas.
- **Gráficos limpios**: anillo 50/30/20 segmentado con separadores finos, iconos en
  baldosas redondeadas teñidas, barras de progreso tipo semáforo (verde → ámbar desde
  el 80 % → rojo por encima del 100 %).

Hay **un único tema**. No hay modo claro/oscuro ni está previsto; al añadir un color
se define un solo valor y se comprueba su contraste.

## Tokens

`src/assets/tokens.css`, espacio de nombres `--t-*`: fuente, alturas (navegación),
márgenes seguros (`env(safe-area-inset-*)`), fondos y tinta, colores por grupo,
estados (`--t-ok`, `--t-warn`, `--t-over`, `--t-over-strong`...).

| Grupo | Color | Tinte |
|---|---|---|
| Necesidades | `#4B45E0` (índigo, también primario) | `#E9E8FB` |
| Deseos | `#F0663D` (coral) | `#FBE4DA` |
| Ahorro | `#1FA971` (verde) | `#DCF0E8` |

`--t-over-strong` (`#B4232A`, 6,5:1 con blanco) es el rojo de exceso definitivo.

## Color por grupo

`src/assets/groups.css` define `[data-group='needs'|'wants'|'savings']` →
`--group-color` / `--group-tint`. Los componentes ponen `:data-group="group"` y usan
esas variables en vez de clases por grupo.

## PrimeVue

- Preset propio sobre Aura en `main.ts` (primario índigo, `darkModeSelector: false`).
- `src/assets/primevue-variables.css` conecta las variables `--p-*` con `--t-*`
  usando `:root:root` para ganar especificidad sin `!important`.
- Atoms propios (`Button`, `Card`, `Input`) envuelven PrimeVue donde hace falta el
  estilo de la app. Algunos campos (descripción, importe) son `<input>` nativos con
  tokens, a propósito, por el aspecto brutalista y el teclado numérico.

## Móvil

- `inputmode="decimal"` / `numeric` en importes para el teclado numérico.
- Viewport bloqueado: la PWA instalada no permite pellizcar para hacer zoom.
- Las hojas (`BottomSheet`) suben desde abajo; los avisos globales y el menú de
  añadir respetan la navegación inferior y los márgenes seguros.
- Transición de ruta en fundido corto, desactivada con `prefers-reduced-motion`.

## Marca

El nombre se escribe siempre **TRIADA**. Iconos en `src/assets/triada-icon-*.svg`;
los PNG de la PWA en `public/` usan la variante "balanced".
