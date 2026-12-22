# Modelo de dominio

Reglas puras en `src/domain/entities/`. Las reglas que hoy solo viven en el adapter
(revisiones de series recurrentes, continuidad entre años) se indican como tales.

## Entidades

```
BudgetYear        año: ingreso mensual de referencia, moneda, reparto
 └─ BudgetMonth   mes 1–12: ingreso habitual, reparto propio opcional, ingresos puntuales
     ├─ BudgetAllocation × 3   una por grupo: allocated, spent
     ├─ Expense               gasto: grupo, categoría, importe, fecha, recurringRuleId?
     └─ OneOffIncome          ingreso puntual: fecha, importe, descripción, reparto
RecurringExpenseRule (solo en datos)   serie: términos, inicio, fin, día, revisiones
Category          por grupo: 9 predeterminadas + propias; borrado lógico
```

Las filas en IndexedDB van en `snake_case`; las entidades en `camelCase`. El mapeo
vive solo en `BudgetRepository.indexeddb.ts`.

## Dinero

Todo importe es un entero en céntimos (unidades menores). La UI convierte con
`toMinorUnits` / `fromMinorUnits` (`src/shared/utils/money.ts`) y formatea con
`useCurrency` (`Intl.NumberFormat`, con agrupación de miles siempre). Nunca se
persiste un `float`.

## Grupos y reparto

- `GroupType`: `needs` (necesidades), `wants` (deseos), `savings` (ahorro e
  inversión). `GROUP_ORDER` fija el orden en todo el código.
- `BudgetSplit`: porcentaje entero por grupo, suma 100. Por defecto 50/30/20
  (`DEFAULT_GROUP_SPLIT`).
- `allocateBudget(income, split)`: única función que reparte el ingreso mensual;
  redondea hacia abajo cada grupo.
- `parseBudgetSplit(raw)`: único lector tolerante (objeto, JSON string o ausente →
  reparto válido con valores por defecto). Lo usan el adapter y la importación.
- `groupShares(buckets)`: proporción real de lo asignado, para el anillo y la leyenda.
- Un mes puede tener `split` propio; si no, usa el del año.

## Balance y estado de un grupo

`GroupBalance.ts`:

- `groupBalance`: `remaining` si `spent ≤ allocated`; si no, `excess` (necesidades,
  deseos) o `extra` (ahorro).
- `groupStatus`: `over` si hay exceso; ahorro `met` al alcanzar el objetivo; resto
  `warn` desde el 80 % usado.

La presentación (porcentaje, ancho de barra, "cerca del límite") está en
`src/shared/utils/budgetProgress.ts`.

## Ingresos puntuales

`OneOffIncome.ts`. Un ingreso puntual lleva su propio `split` (el elegido o, por
defecto, el del mes o el del año). `splitOneOffIncome` lo reparte sin perder
céntimos: parte entera por porcentaje y los céntimos sobrantes a las fracciones
mayores, desempatando por orden de grupo. Al leer un mes, `getBudgetMonth` suma esas
partes a `allocated`; `monthly_income` no cambia.

## Categorías

Nueve predeterminadas (tres por grupo, `DEFAULT_CATEGORIES`), traducidas por id. Las
propias llevan `name`. Borrar una categoría es un borrado lógico (`deletedAt`) que
reasigna sus gastos y sus reglas recurrentes (incluidas las revisiones) a otra del
mismo grupo (`softDeleteCategoryAndReassign`). Las listas pueden pedir también las
inactivas, para mostrar gastos antiguos.

## Gastos recurrentes

Una regla (`recurring_expense_rules`) genera un gasto por mes con `recurring_rule_id`.

- **Inicio y fin**: `start_year/start_month` y `end_year/end_month` (`null` = sin fin).
  Dar de baja desde un pago borra ese pago y los siguientes y fija el fin en el mes
  anterior. No hay otra forma de terminar una serie: `endRecurringSeries` se quitó
  al dejar de usarse.
- **Día**: `day` guarda el día del mes; la fecha de cada ocurrencia se ajusta al
  último día si el mes es más corto (`dateInPeriod`). Las reglas antiguas sin `day`
  lo deducen de sus gastos.
- **Alcance de los cambios**: siempre desde un pago concreto (`applyToFuture`,
  obligatorio en `updateExpense` y `deleteExpense`: antes, omitirlo cambiaba toda la
  serie, al revés que el valor por defecto de la interfaz). Sin él, el cambio solo toca ese pago y lo separa de la serie; con él, toca ese
  pago y los siguientes y crea una **revisión**. `ExpenseEditor` lo decide por
  `scope`: `series` (Año) lo activa siempre; `payment` (Mes) solo si se marca
  "Aplicar también a los pagos siguientes".
- **Revisiones**: `revisions` es una lista de términos (grupo, categoría, importe,
  descripción) con el periodo desde el que rigen. `recurringTermsAt(rule, periodo)`
  da los términos vigentes. Hoy viven en el adapter, no en `domain`.

### Frecuencia

Mensuales y de otras frecuencias son la misma serie; `interval_months` guarda la
frecuencia cuando es mayor que 1, sin tope (ausente = mensual). Al crear un gasto se
admite cualquier entero desde 1 (`canRepeatEvery`); "cada 1 mes" se guarda sin
`interval_months`. Al importar, `isRepeatInterval` exige un entero mayor que 1.
Reglas en `src/domain/entities/Recurrence.ts`.

- **Cadencia**: `occursIn` cuenta meses desde el inicio de la serie. Dos plazos a
  distancia irregular (junio y noviembre) son dos series anuales.
- **Próximo pago**: `getRecurringExpenses(hoy)` lista todas las series vivas, con
  `intervalMonths` (1 = mensual) y la fecha del próximo pago, sin crear años. Salta los
  pagos quitados o editados de forma individual y omite las series terminadas o
  cortadas por un año independiente. La vista Año la pide al abrirse, no en cada cambio de año. Editar o eliminar desde
  ella abre ese pago con `ExpenseEditor.openNextPayment`, sin cambiar de vista.
- **`Expense.repeatMonths`** sale de la regla al leer el gasto (no se guarda en su
  fila), así que los pagos antiguos de una serie terminada lo conservan.
- **Editar o dar de baja desde la lista** abre el próximo pago; si cae en un año que
  no existe, se crea con `ensureBudgetForMovement`.
- **Sin cambio de cadencia**: para cambiarla se da de baja la serie y se crea otra.

## Presupuesto continuo

Implementado en `ensureBudgetYear(year)` (adapter). Sustituye al antiguo panel de
"extender presupuesto".

- **Cuándo**: al abrir un año que no tiene ingreso (no existe, o es un borrador sin
  ingreso) y que no está ya marcado como `continued`.
- **Fuente**: el último mes con ingreso de un año anterior. Se copian su ingreso,
  moneda y reparto; el año resultante queda con `continued: true`.
- **Recurrentes**: pasan las reglas vivas al empezar el año, desde el último año
  "independiente" (no continuado). Si el borrador ya tiene una serie equivalente
  (`recurringToCopy`: mismo grupo, categoría, descripción y cadencia; primero con el mismo
  importe), la serie del borrador manda y la de origen termina en diciembre.
- **Años independientes**: un año configurado por su cuenta (no continuado) es un
  límite. Los cambios "desde este mes" de ingreso y las series nuevas recorren los
  años continuados siguientes, pero se detienen en el primero independiente.
- **Ingreso**: `updateMonthlyIncomeFromMonth` marca el mes de inicio con
  `income_change` y se propaga hasta el siguiente mes que tenga su propio cambio.
- **Reparto**: `updateBudgetSplitFromCurrentMonth` aplica el nuevo reparto desde el
  mes actual a todos los años desde el actual. Los meses anteriores sin `split`
  propio guardan el reparto que tenían, para que el pasado no cambie.
- **Movimiento con fecha fuera de presupuesto**: `ensureBudgetForMovement` crea el
  año (ingreso 0, moneda y reparto del de referencia) o completa el mes y sus
  asignaciones.
