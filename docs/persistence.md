# Persistencia

Todo en el navegador: IndexedDB para los datos y `localStorage` para preferencias.

## IndexedDB

Base `triada-web`, versión `DB_VERSION` (hoy 6) en `src/data/database/indexeddb.ts`.

| Store | Clave | Índices |
|---|---|---|
| `budget_years` | `id` | — |
| `budget_months` | `id` | `by_budget_year_month` (`budget_year_id`, `month`), único |
| `budget_allocations` | `id` | `by_budget_month` |
| `budget_expenses` | `id` | `by_budget_month_group` (`budget_month_id`, `group`), `by_recurring_rule_id` |
| `one_off_incomes` | `id` | `by_budget_month` (`budgetMonthId`) |
| `recurring_expense_rules` | `id` | — |
| `expense_categories` | `id` | `by_group` |

- La migración es aditiva: `onupgradeneeded` crea el store o el índice que falte. Un
  cambio de esquema sube `DB_VERSION` y añade su bloque sin borrar datos.
- Campos opcionales añadidos sin migración (se toleran ausentes al leer):
  `budget_years.continued`, `budget_months.split`, `budget_months.income_change`,
  `recurring_expense_rules.day`, `recurring_expense_rules.revisions`,
  `recurring_expense_rules.interval_months`.
- `one_off_incomes` guarda la entidad en `camelCase`; el resto de stores, filas en
  `snake_case`.
- `onversionchange` cierra la conexión; un upgrade bloqueado por otra pestaña se
  rechaza con error.

## Transacciones

- `writePlan(extraStores, work)` abre una transacción `readwrite` sobre años, meses y
  asignaciones (más los stores extra) y espera a la vez a `work` y al fin de la
  transacción. Si algo falla, no se escribe nada.
- `readPlan(tx)` lee años y meses dentro de esa misma transacción.
- Dentro de una transacción solo se esperan peticiones de esa transacción: esperar
  otra cosa la confirma antes de tiempo.
- `saveExpenses` aplica altas, cambios y bajas de gastos (y la regla, si la hay)
  ajustando `spent` de las asignaciones en la misma transacción.

## Copia de seguridad

`BudgetRepository.snapshot.ts`:

```ts
{
  meta: { format: 'triada-db-export', schemaVersion: 1, exportedAt, appVersion },  // appVersion = __APP_VERSION__ (package.json)
  data: { budget_years, budget_months, budget_allocations, budget_expenses,
          recurring_expense_rules, expense_categories, one_off_incomes? }
}
```

- Exportar descarga o comparte un JSON (`useDatabaseBackup`: Web Share API si está
  disponible, si no `<a download>`).
- Importar valida formato, versión, fechas e intervalos de repetición (`assertValidBudgetDatabaseSnapshot`) y
  **reemplaza** todos los datos. Tolera copias antiguas: sin `one_off_incomes`,
  repartos como JSON string y categorías con la forma por columnas de la app nativa
  anterior.
- Borrar todos los datos (`clearDatabase`) vacía los stores y reinicia el
  recordatorio de copia.

## localStorage

| Clave | Uso |
|---|---|
| `triada-locale` | Idioma elegido. |
| `triada-currency` | Moneda elegida. |
| `triada-last-backup` | Fecha de la última copia (al importar, la de la copia). |
| `triada-first-seen` | Primera vez que se vio una pantalla con recordatorio. |
| `triada-backup-snooze` | Hasta cuándo está pospuesto el recordatorio. |
| `triada-pwa-install-dismissed` | El usuario cerró la oferta de instalación. |

El recordatorio de copia aparece en la vista Año pasados 30 días desde la última
copia (o desde la primera visita) y se puede posponer 7 días.
