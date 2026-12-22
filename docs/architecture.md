# Arquitectura

Vue 3 (`<script setup>`) + TypeScript estricto + Vite + Pinia + vue-router +
PrimeVue 4 + vue-i18n. PWA con `vite-plugin-pwa` (Workbox).

## Capas

```
domain/     reglas puras de negocio, sin Vue ni IndexedDB
data/       infraestructura: apertura de IndexedDB, repositorio, formato de copia
shared/     componentes, composables, utilidades de presentación, i18n
features/   pantallas por funcionalidad (dashboard, settings, setup)
```

Dependencia hacia abajo: `features` → `shared` → `data` → `domain`. Nada de
`domain` conoce la infraestructura.

No se usa Arquitectura Hexagonal formal ni DDD táctico. Se mantiene la idea de fondo
(dominio puro y testeable, persistencia detrás de una fachada) sin esa ceremonia.
Los componentes compartidos sí siguen la división `atoms` / `molecules`.

## Repositorio

- **Contrato**: `BudgetRepository.types.ts`.
- **Adapter único**: `BudgetRepository.indexeddb.ts` (Capacitor/SQLite se quitó;
  ver [`decisions.md`](./decisions.md)).
- **Fachada**: `BudgetRepository.ts` re-exporta los métodos del adapter
  (desestructurados; no usan `this`) y añade helpers de orquestación:
  - `budgetExists()` — lo usa el guard del router.
  - `getActiveBudgetYear()` — año actual (continuándolo si hace falta) o el último.
  - `ensureBudgetForMovement(date, referencia)` — garantiza año, mes y asignaciones
    para una fecha cualquiera.

La UI importa siempre de `@/data/repositories`. Las operaciones que tocan varios
stores se hacen en una sola transacción (`writePlan`), para que un fallo no deje
datos a medias. Detalle en [`persistence.md`](./persistence.md).

## Estado

Pinia está instalado pero hoy no hay ningún store: cada página carga lo que necesita del
repositorio y lo guarda en `ref`s locales. Para evitar carreras al cambiar rápido de
mes o año, las cargas comprueban que siguen siendo la última (`monthLoadId` en Mes,
comparación de año en Año). Preferencias en `localStorage`: idioma, moneda,
recordatorio de copia, aviso de instalación ([`persistence.md`](./persistence.md)).

## Arranque (`src/main.ts`)

1. Lanza `initDatabase()` **sin esperar**.
2. Crea la app, registra Pinia, router, i18n, PrimeVue (preset propio sobre Aura,
   `darkModeSelector: false`) y Toast.
3. Registra `router.beforeEach` **en síncrono**: rutas `meta.app` sin presupuesto →
   `/setup`; `/setup` con presupuesto → `/year`. Ver trampa en
   [`for-agents.md`](./for-agents.md#trampas-conocidas).
4. Espera la BD. Si IndexedDB no está disponible, pinta una pantalla de error de
   almacenamiento traducida y no monta la app.
5. `app.mount('#app')`.

`App.vue` registra el Service Worker (`useRegisterSW`) y muestra los avisos globales
(actualización disponible, oferta de instalación) y la navegación inferior.

## Rutas

Todas con carga diferida. `meta.app` marca las pantallas de la app (con navegación
inferior y presupuesto obligatorio). `scrollBehavior` no mueve el scroll si solo
cambia la query (por ejemplo al cambiar de mes).

## i18n

`es` por defecto, `en` como fallback; el idioma elegido se guarda en `localStorage`
(`triada-locale`). Al añadir claves se actualizan `es.ts` y `en.ts` a la vez. PrimeVue
recibe su propio locale y se actualiza al cambiar de idioma.

## Componentes destacados

- `TriadaRing` — anillo segmentado por grupo (conic-gradient) con lo gastado.
- `ExpenseEditor` (dashboard) — hoja de edición y diálogo de eliminar gasto, con el
  alcance por pago; lo usan Mes (historial) y Año (gastos recurrentes).
- `MovementList` — lista de movimientos con editar y eliminar; la usan Recurrentes,
  Ingresos puntuales y el historial de gastos. Es genérica: cada fila lleva su
  objeto de origen (`source`) y lo devuelve al editar o eliminar.
- `BudgetHero` — tarjeta con anillo y leyenda; la usan Año y Mes. En Mes añade a
  la derecha de la cifra las líneas "Nómina" y "Puntuales (N)", cada una con su
  lápiz.
- `GroupDisplay` — tarjeta de grupo: asignado, gastado, restante/extra, barra semáforo.
- `BottomSheet` / `TransactionSheet` / `TransactionField` — hoja inferior común para
  gastos e ingresos.
- `BudgetSplitEditor` — editor del reparto con vista previa.
- `features/dashboard/components/` — `ExpenseSheet`,
  `OneOffIncomePanel`, `RecurringExpensesSection` (en Año), `PaymentScopeField`,
  `SpendTrend`, `TopCategories`.
