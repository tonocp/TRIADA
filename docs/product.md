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
| `/month` | Mes | Detalle: anillo del mes, tarjetas por grupo con su historial, movimientos mensuales. |
| `/settings` | Ajustes | Idioma, moneda, reparto, copia de seguridad y borrar todos los datos. |

`/` redirige a `/year`. Las rutas con `meta.app` exigen presupuesto; sin él, el guard
lleva a `/setup`. La navegación inferior (Año / Mes / Ajustes + botón central de
añadir) solo aparece en esas rutas. El manifest incluye el atajo "Añadir gasto"
(`/month?action=add`). La oferta de instalación es un aviso global en `App.vue`.

## Movimientos

- **Gasto**: importe, grupo, categoría, fecha, descripción opcional y, si se quiere,
  recurrente. El historial se ordena por fecha.
- **Gasto periódico**: un gasto normal con "Repetir cada (meses)", cualquier número
  entero (vacío o 0 = no se repite; 1 = recurrente mensual), por ejemplo 12 para un
  seguro anual. Se muestra como
  "Cada N meses" o, si son años enteros, "Cada año" / "Cada N años". Cada pago se registra entero en su mes,
  sin prorratear. Se gestiona desde "Periódicos" en la vista Mes (aparece cuando hay
  alguno activo), que muestra el próximo pago, o desde el historial. Al editarlo o
  borrarlo se elige: solo ese pago o ese y los siguientes.
- **Gasto recurrente**: se repite cada mes desde el de inicio. Al editarlo o borrarlo
  se elige el alcance: solo este mes o desde este mes en adelante.
- **Ingreso puntual**: un ingreso extra fechado (paga extra, regalo...) que se
  reparte entre los grupos con el reparto del mes o uno propio. No cambia el ingreso
  habitual.
- **Ingreso mensual**: se cambia "desde este mes"; los meses anteriores no se tocan.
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
  recurrentes y periódicos para que la serie termine sola tras el último (por ejemplo,
  una financiación de 12 cuotas). Debe valer para ambos: el caso más típico es una
  cuota mensual, que es un recurrente. Preferido frente a "hasta fecha" porque las
  financiaciones se cuentan en cuotas; reutilizaría el fin de serie de "Dar de baja".
  Opcional: mostrar "Cuota 3 de 12" en las listas.
- **Ingresos puntuales que se repiten** (por ejemplo, pagas extra).
