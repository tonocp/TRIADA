# Tests y herramientas

## Método

TDD obligatorio: test que falla → cambio mínimo → refactor con todo en verde. Ningún
cambio de comportamiento sin su test (unitario, de integración o E2E según alcance).

## Vitest

- **Unitarios** (`*.spec.ts` junto al código): dominio, utilidades, composables,
  componentes y la fachada (`BudgetRepository.spec.ts`).
- **Integración** del repositorio con `fake-indexeddb`:
  `BudgetRepository.indexeddb.integration.spec.ts`, `ContinuousBudget`,
  `OneOffIncome`, `RecurringExpense`, `RepeatingExpense`... Helpers comunes en
  `src/data/repositories/testSupport.ts` (`openFakeDatabase`, `seedEmptyYear`,
  `abortOnWrite` para probar que una transacción no deja datos a medias).
- **Cobertura**: 100 % de líneas sobre `src/` (`vitest run src --coverage`). Solo se
  excluyen, de forma explícita en `vitest.config.ts`, archivos sin lógica: tipos de
  entidades, el barrel `index.ts` y los diccionarios de idioma.
- Un composable que llama a `useI18n` no llega al 100 % sin montar un componente: se
  prefieren funciones puras que reciben `t`/`te` (por ejemplo `categoryLabeller`).

## Cypress

`pnpm test:e2e` construye, levanta `preview` en `:4173` y ejecuta:

- `budget-flow.cy.ts`: configuración inicial, redirecciones, persistencia tras
  recargar, gastos, recurrentes, ingresos puntuales, presupuesto continuo, reparto,
  idioma y moneda, copia de seguridad, offline con el SW activo.
- `pwa-install.cy.ts`: oferta de instalación nativa e instrucciones para Safari.

Obligatorio cuando cambian pantallas o flujos. `pnpm test:e2e:dev` abre Cypress
contra `vite dev`. Si falta el binario: `pnpm exec cypress install`.

## Calidad

```bash
pnpm build:check   # format + test:unit:coverage + type-check + lint:check (solo src/)
pnpm build         # type-check + build de producción
```

- Husky `pre-commit` ejecuta `pnpm build:check`; commitlint exige Conventional
  Commits. No se saltan los hooks.
- ESLint + Prettier propios del repo; `vue-tsc` en modo estricto.
- Node fijado (`.nvmrc`, `engines`) y dependencias con versión exacta.

## Convenciones de código

- Sin comentarios en el código (solo directivas). El porqué va a `docs/`, a la
  descripción de un test o al mensaje de commit.
- `import type` para importaciones de tipos; sin `any` salvo justificación.
- Sin código muerto ni abstracciones especulativas; las pasadas de `/simplify` lo
  vigilan.
