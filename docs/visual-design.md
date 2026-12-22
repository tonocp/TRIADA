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

### Escala de espaciado

Todas las tarjetas de Año, Mes y Ajustes usan la misma escala; no se escriben
márgenes a mano entre tarjetas.

| Token | Valor | Uso |
|---|---|---|
| `--t-space-stack` | 12 px | Entre tarjetas del mismo tipo (grupos, meses) |
| `--t-space-block` | 16 px | Entre bloques distintos (título, selector, tarjeta principal, grupos) |
| `--t-space-section` | 24 px | Antes de cada sección con título (`.page-section`) |
| `--t-card-pad` | 16 px | Margen interior de toda tarjeta |

Clases compartidas en `style.css`: `.page-header` (título de vista), `.page-section` y
`.section-heading` (título de sección). Las listas de Recurrentes, Ingresos puntuales
e historial de gastos son un único componente, `MovementList`: tarjeta con filas
separadas por una línea fina; concepto en negrita, "importe · detalle" en texto
secundario (importe en negro, detalle en gris) y etiquetas de categoría y
frecuencia. La tarjeta principal mantiene a propósito
esquina de 12 px y sombra de 4 px para destacar. Un E2E mide estas distancias.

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

## Cabeceras de Año y Mes

- Las dos vistas comparten estructura: título (`.page-header`), selector de periodo
  en tarjeta con flechas (`.period-switcher`, `.period-label`, en `style.css`) y
  `BudgetHero` con el anillo a 150 px.
- En `BudgetHero` la etiqueta y la cifra van juntas a la izquierda. En Mes, a la
  derecha, las líneas "Nómina X ✎" y "Puntuales (N) X ✎" con los importes
  alineados; si no caben (cifras muy largas o pantallas de menos de 390 px), bajan
  debajo de la cifra.

## Móvil

- `inputmode="decimal"` / `numeric` en importes para el teclado numérico.
- Viewport bloqueado: la PWA instalada no permite pellizcar para hacer zoom.
- Las hojas (`BottomSheet`) suben desde abajo; los avisos globales y el menú de
  añadir respetan la navegación inferior y los márgenes seguros.
- Transición de ruta en fundido corto, desactivada con `prefers-reduced-motion`.

## Marca

El nombre se escribe siempre **TRIADA**. Iconos en `src/assets/triada-icon-*.svg`;
los PNG de la PWA en `public/` usan la variante "balanced".
