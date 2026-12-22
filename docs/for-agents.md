# Mapa para agentes

Contexto denso para cargar antes de tocar el repo. El resto de `docs/` profundiza.
Las normas de trabajo (TDD, comandos, commits) están en [`AGENTS.md`](../AGENTS.md).

## Qué es esto

Vue 3 + TS + Vite + Pinia + PrimeVue 4 + vue-i18n. Presupuesto personal 50/30/20:
año como pantalla principal, mes como detalle, "añadir gasto" como acción central.
PWA offline-first sin backend: todo el estado en IndexedDB
([`persistence.md`](./persistence.md)).

## Invariantes

1. **Dinero siempre en céntimos enteros** (`amount`, `monthly_income`, `allocated`,
   `spent`). Conversión solo en el borde de la UI con `src/shared/utils/money.ts`.
2. **Tres grupos y en este orden**: `needs`, `wants`, `savings` (`GROUP_ORDER`).
   Cada mes tiene exactamente una asignación por grupo.
3. **Un reparto (`BudgetSplit`) son tres enteros 0–100 que suman 100**
   (`isValidBudgetSplit`). Lectura tolerante solo con `parseBudgetSplit`.
4. **`allocateBudget` redondea hacia abajo** cada grupo: la suma puede quedar unos
   céntimos por debajo del ingreso. Es intencionado.
5. **`allocation.spent` es un total acumulado guardado**, no se recalcula al leer.
   Toda alta, edición o baja de gasto lo ajusta en la misma transacción.
6. **Ingresos puntuales no tocan `monthly_income`**: se suman a `allocated` al leer
   el mes (`getBudgetMonth`).
7. **La UI solo habla con la fachada** `src/data/repositories/BudgetRepository.ts`,
   nunca con `BudgetRepository.indexeddb.ts`.
8. **El código no lleva comentarios** (solo directivas `eslint`/`@ts-*`/`/// <reference>`).
   El porqué va aquí o en el resto de `docs/`.

## Mapa de archivos

```
src/domain/entities/            reglas puras: reparto, grupos, balance, ingresos puntuales, cadencia y continuidad recurrente
src/data/database/indexeddb.ts  apertura de la BD, stores e índices (DB_VERSION)
src/data/repositories/
  BudgetRepository.ts           fachada: re-exporta el adapter + helpers (getActiveBudgetYear, ensureBudgetForMovement)
  BudgetRepository.types.ts     contrato BudgetRepository
  BudgetRepository.indexeddb.ts adapter único: filas snake_case ↔ entidades camelCase, transacciones
  BudgetRepository.snapshot.ts  formato de copia de seguridad y su validación
  testSupport.ts                helpers de integración (fake-indexeddb)
src/features/dashboard/         páginas Año (YearSummaryPage) y Mes (DashboardPage), hojas y paneles
src/features/settings/          ajustes: idioma, moneda, reparto, copia de seguridad, borrar datos
src/features/setup/             primer arranque: ingreso, moneda, reparto
src/shared/components/          atoms (Button, Card, Input) y molecules (TriadaRing, GroupDisplay, BottomSheet...)
src/shared/composables/         useCurrency, useDatabaseBackup, useBackupReminder, usePwaInstall
src/shared/utils/               money, period, budgetProgress, groupCard, daysAgo
src/shared/i18n/                es (por defecto) y en (fallback)
src/assets/                     tokens.css, groups.css, puente de variables PrimeVue
src/main.ts                     arranque, preset PrimeVue, guard del router
cypress/e2e/                    budget-flow.cy.ts, pwa-install.cy.ts
```

Dirección de dependencia: `domain` ← `data` ← `shared` / `features`. `domain` no
importa nada de Vue ni de IndexedDB (la única excepción es el tipo
`SupportedCurrency`).

## Trampas conocidas

- **El guard del router se registra antes del primer `await`** en `main.ts`.
  `app.use(router)` lanza la navegación inicial en el siguiente microtask; si
  `beforeEach` se registra después de `await initDatabase()`, esa navegación pasa
  sin guard y un usuario con presupuesto que entra en `/setup` no se redirige a
  `/year`. Un `/simplify` ya lo rompió una vez (el E2E de esa redirección falló).
  Forma segura actual: lanzar `initDatabase()` sin esperar, montar app + guard en
  síncrono y esperar la BD solo antes de `app.mount()`.
- **IndexedDB no clona un `Proxy` de Vue** (`DataCloneError`). Lo que venga de un
  `ref`/`reactive` pasa por `parseBudgetSplit` (o se copia a objeto plano) antes de
  un `put`.
- **No esperes promesas ajenas a IndexedDB dentro de una transacción**: la
  transacción se auto-confirma en cuanto queda sin peticiones pendientes. Dentro de
  `writePlan` solo se esperan `requestToPromise(...)` de esa misma transacción.
- **`ensureBudgetYear` escribe**: abre una transacción `readwrite` y puede crear o
  completar un año continuado. Llamarlo para "leer" el año activo es correcto, pero
  no es gratis. Ver [`domain-model.md`](./domain-model.md#presupuesto-continuo).
- **Años duplicados**: pueden existir varias filas `budget_years` para el mismo año
  (por ejemplo una vacía, sin meses). Al elegir se prefiere la que tiene meses; al
  buscar límites "independientes" solo cuentan las filas con meses.
- **Cálculo con decimales**: `1.005 * 100` da `100.499…`. En tests de dinero usa
  valores que redondeen limpio (`1.006`).
- **`Intl` en español no agrupa 1000–9999** sin `useGrouping: true`. El lib de TS
  está en ES2020: `useGrouping: 'always'` (string) no compila.
- **Cypress compara textos de moneda exactos**: cualquier cambio de formato toca
  `budget-flow.cy.ts`.
- **Con el Service Worker activo, `pnpm preview` puede servir un build viejo.**
  Desregistra el SW y limpia cachés desde la consola si un cambio no aparece.

## Verificación

```bash
pnpm build:check   # format + Vitest con 100 % de líneas + type-check + lint
pnpm test:e2e      # build + preview + Cypress; obligatorio si cambian pantallas
```

## Qué NO hacer sin preguntar

- `git commit`, `push` o abrir PR. El usuario revisa todo antes; al terminar, se le
  pasa un mensaje Conventional Commit corto y sin scope.
- Añadir comentarios al código.
- Proponer modo oscuro: hay un único tema ([`decisions.md`](./decisions.md)).
- Reabrir las reglas de avisos de exceso y de ahorro ([`product.md`](./product.md)).
- Añadir dependencias, fuentes o recursos de CDN (rompe el offline).
- Dejar `docs/` desactualizado tras un cambio de funcionalidad o de decisión.
