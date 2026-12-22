# Producto

## Qué es

Un **registro de gastos** organizado con la regla 50/30/20. No es un asesor: no
emite veredictos ni textos aleccionadores, solo números y color. El usuario decide
qué hacer con ellos.

- Sin cuentas, sin servidor, sin sincronización. Los datos viven en el dispositivo;
  la única forma de moverlos es la copia de seguridad JSON.
- Español (por defecto) e inglés. Euro (por defecto) o dólar.
- Instalable como PWA y usable sin conexión, pensada primero para el móvil.

## Pantallas

| Ruta | Pantalla | Papel |
|---|---|---|
| `/setup` | Configuración inicial | Solo sin presupuesto: ingreso mensual, moneda, idioma y reparto. |
| `/year` | Año | Pantalla de llegada: anillo del año, totales por grupo, tendencia mensual, top 5 categorías, meses y aviso de copia de seguridad. |
| `/month` | Mes | Detalle: anillo del mes, tarjetas por grupo con su historial, nómina editable y gastos recurrentes. |
| `/settings` | Ajustes | Idioma, moneda, reparto, copia de seguridad, eliminar todos los datos y, al pie, la versión de la app (`__APP_VERSION__`, sale de `package.json` al compilar). |

`/` redirige a `/year`. Las rutas con `meta.app` exigen presupuesto; sin él, el guard
lleva a `/setup`. La navegación inferior (Año / Mes / Ajustes + botón central de
añadir) solo aparece en esas rutas. El manifest incluye el atajo "Añadir gasto"
(`/month?action=add`). La oferta de instalación es un aviso global en `App.vue`.

## Movimientos

- **Gasto**: importe, grupo, categoría, fecha y descripción opcional. El historial se
  ordena por fecha.
- **Gasto recurrente**: un gasto con "Repetir cada", un contador de meses con − y +
  (0 = no se repite) que solo admite dígitos, sustituye el 0 por lo que se teclea
  (esté donde esté el cursor, para que un 6 no se lea 60) y muestra al lado la duración en
  palabras ("1 mes", "2 años y 5 meses"): 1 para el alquiler, 12 para un seguro
  anual, 24 para algo bienal. En las listas se lee "Cada mes", "Cada año" o "Cada"
  más esa duración.
  Cada pago se registra entero en su mes, sin prorratear. Se crean solo desde
  "Registrar gasto"; la sección "Gastos recurrentes" de la vista Año los lista,
  ordenados por próximo pago, y solo sirve para editar o eliminar: abre ahí mismo la
  hoja o el diálogo de ese próximo pago, sin salir de Año. Hay dos caminos, y los
  pagos anteriores se conservan en ambos:
  - **Desde Año** se cambia o se termina la serie: siempre desde el próximo pago
    en adelante, sin opciones; la hoja lo indica con "Desde el …".
  - **Desde el historial del mes** se corrige ese pago: por defecto solo él, con
    la casilla "Aplicar también a los pagos siguientes".
- **Ingreso puntual**: un ingreso extra fechado (paga extra, regalo...) que se
  reparte entre los grupos con el reparto del mes o uno propio. No cambia el ingreso
  habitual. En la tarjeta del mes aparecen agrupados bajo la nómina, "Puntuales (N)
  total ✎"; el lápiz abre la lista "Ingresos puntuales", con editar y eliminar por
  fila.
- **Ingreso mensual**: la vista Mes se titula "Presupuesto mensual" y su tarjeta
  muestra "Ingresos mensuales" (nómina más ingresos puntuales, no editable) y debajo,
  siempre, "Nómina X ✎"; tocándola se edita la nómina "desde este mes" y los meses
  anteriores no se tocan. Año se titula "Presupuesto anual" y muestra "Ingresos
  anuales". El anillo del mes enseña lo registrado y, debajo, el % sobre los
  ingresos (`spendingPercent`, el mismo cálculo que el % del año).
- **Fecha fuera de cualquier presupuesto**: se crea automáticamente el presupuesto de
  ese año, sin cambiar el año activo.

## Presupuesto continuo

No hay que "crear el año siguiente": al llegar a un año nuevo se continúa el último
con ingreso (mismo ingreso, reparto, moneda y gastos recurrentes vivos). Cambiar el
reparto en Ajustes aplica desde el mes actual a todos los años existentes; los meses
pasados conservan el reparto que tenían. Detalle en
[`domain-model.md`](./domain-model.md#presupuesto-continuo).

## Reglas cerradas (no reabrir)

Decididas por el usuario el 2026-12-01:

- **Avisos de exceso solo con agregados**. La vista anual avisa si el total anual de
  un grupo supera su asignación anual; no hay avisos por mes concreto aunque un mes
  se pasara.
- **El ahorro es un objetivo, no un gasto**. Superarlo no es exceso: la tarjeta
  muestra "Aportado" / "Por aportar" y, si se supera, el porcentaje real (por ejemplo
  120 %) y "Extra". Nunca un "Restante" negativo. Sin asignación: "Sin asignación" +
  "Extra".
- Regla de negocio en `src/domain/entities/GroupBalance.ts`
  (`remaining` / `excess` / `extra`; estados `ok` / `warn` ≥ 80 % / `over` / `met`).
  Presentación en `src/shared/utils/budgetProgress.ts`.

## Fuera de alcance

- Modo claro/oscuro: hay un único tema.
- Cuentas, nube o sincronización entre dispositivos.
- Avisos por mes en la vista anual.
- Consejos o mensajes de "lo estás haciendo bien/mal".

## Posibles mejoras (sin decidir)

- **Número de pagos de una serie**: un campo opcional "Número de pagos" en gastos
  recurrentes para que la serie termine sola tras el último (por ejemplo, una
  financiación de 12 cuotas). Preferido frente a "hasta fecha" porque las
  financiaciones se cuentan en cuotas; reutilizaría el fin de serie de "Eliminar este pago y los siguientes".
  Opcional: mostrar "Cuota 3 de 12" en las listas.
- **Ingresos puntuales que se repiten** (por ejemplo, pagas extra).
