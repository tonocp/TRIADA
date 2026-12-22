# Registro de decisiones

Una entrada por decisión, la más reciente arriba. Si una decisión sustituye a otra,
se dice y se enlaza; la antigua no se borra.

Formato: **fecha — decisión.** Contexto y porqué. Consecuencias.

---

### 2026-12-21 — Recurrentes y periódicos unificados

Sustituye en parte a la decisión del 2026-12-18: ya no hay "periódicos" aparte. Un
gasto recurrente es cualquier gasto que se repite cada N meses, y 1 es mensual.

- **Porqué**: por dentro ya eran la misma serie y, con la frecuencia libre, solo los
  separaba la interfaz: dos botones, dos listas, dos hojas y dos formas de editar.
- **Una entrada para crear**: solo "Registrar gasto", con "Repetir cada (meses)". La
  lista de recurrentes es solo para gestionar; si está vacía, explica cómo crear uno.
- **Alcance por pago, no por mes**: editar o eliminar parte de un pago, desde la
  lista (próximo pago) o desde el historial, que ahora permite tocar también los
  mensuales. El alcance por defecto depende del camino (ver "Dos caminos" más
  abajo).
- **La nómina sale de la hoja de recurrentes**: se edita desde una línea fija
  "Nómina X ✎" bajo el total de la cabecera del mes. Se probó con el lápiz sobre el
  total, pero con ingresos puntuales prometía editar 2.300 € y abría 1.800 €; la
  línea solo cuando hay puntuales se descartó porque mueve el sitio de editar.
  Se probó también "✎ Editar" al otro extremo de la línea; el lápiz junto a la
  cifra basta y la relaciona con lo que edita. La hoja intermedia "Movimientos
  mensuales" desaparece y el botón "Recurrentes" abre la lista directamente.
- **Mes con la misma cabecera que Año**: título "Presupuesto mensual", selector en
  tarjeta como el del año, etiqueta y cifra juntas y anillo del mismo tamaño. Lo
  único propio de Mes es la línea de la nómina (y la de puntuales).
- **Títulos "Presupuesto mensual / anual" y cifra "Ingresos mensuales / anuales"**:
  sustituyen a "Resumen…", "Ingreso Mensual", "Ingreso anual planificado" e
  "Ingresos totales…". La etiqueta ya no cambia según haya puntuales: la línea de
  nómina ya distingue la parte fija. Se probó "Presupuesto del mes" como etiqueta de
  la cifra y se movió al título.
- **Anillo del mes sin "de X"**: repetía la cifra de justo encima; ahora muestra el %
  registrado, como el del año.
- **Ingresos puntuales dentro de la tarjeta**: la lista suelta bajo la tarjeta
  (añadida el 2026-12-14 con los ingresos puntuales) tenía un tercer estilo, quedaba
  separada de la cifra que explica y escondía el importe. Ahora una línea
  "Puntuales (N) total ✎" bajo la nómina, alineada con ella, abre la lista en un
  diálogo. Se quitó también la frase "Habitual: X · Puntuales: Y", que repetía la
  línea de nómina.
- **Un solo componente para las listas de movimientos** (`MovementList`):
  Recurrentes, Puntuales y el historial de gastos dejan sus marcados propios y el
  borde fino de 1 px de PrimeVue. Fila compacta: concepto, "importe · detalle" y, si
  hay, etiquetas de categoría y frecuencia. El importe va en negro con peso normal,
  y la fecha en gris: se probó en negrita roja (gasto) y verde (ingreso), pero el
  rojo se confundía con el de "excedido".
  Si un gasto no tiene concepto, la categoría ocupa su lugar y no se repite como
  etiqueta. El título del historial ya no lleva el número de gastos ("Gastos de
  Necesidades") y el diálogo pierde el botón "Cerrar" (queda la ✕).
- **Escala de espaciado única** (`--t-space-stack/block/section`, `--t-card-pad`): una
  auditoría encontró 16 px vs 24 px entre la tarjeta principal y los grupos según la
  vista, cuatro márgenes interiores distintos y dos estilos de título de sección. Año
  gana el título "Meses" sobre la cuadrícula y Ajustes usa el mismo título de vista.
- **"Gastos recurrentes" pasa de botón en Mes a sección en Año**: la lista no
  depende del mes (todas las series, de todos los grupos, con su próximo pago) y es
  una vista de conjunto. Se descartó quitarla porque el historial solo enseña los
  pagos de ese mes y grupo: un seguro anual no aparecería hasta su mes. Antes se
  probó como botón secundario con borde en la cabecera del mes. Editar o eliminar
  desde Año abre la hoja o el diálogo en Año (`ExpenseEditor`, compartido con Mes);
  se descartó llevar al mes del pago porque sacaba de la vista en la que se estaba.
- **Nómina y puntuales a la derecha de la cifra**, donde estaba "Recurrentes". La
  cabecera de `BudgetHero` deja de aceptar una acción.
- **Un solo verbo, "Eliminar"**: sustituye a "Borrar" y "Dar de baja" en toda la
  app. Lo que aclaraba "dar de baja" (los pagos anteriores se conservan) lo dice el
  texto del diálogo.
- **Dos caminos para editar o eliminar un recurrente**, según dónde se esté. Desde
  Año se cambia el compromiso (sube la luz): siempre desde el próximo pago en
  adelante, sin casilla, y la hoja cambia el mes por "Desde el …". Desde el mes se
  corrige lo ocurrido (esta factura fue distinta): por defecto solo ese pago, con
  "Aplicar también a los pagos siguientes". Sustituye a la casilla única "Solo el
  pago del…", desmarcada por defecto en los dos sitios, que obligaba a pensar el
  alcance cada vez y en el mes cambiaba los pagos futuros sin querer. "Toda la
  serie" nunca reescribe pagos pasados: el historial y los meses cerrados no
  cambian.
- **Sin tope de meses**: se probó limitar a 12 porque "cada 13 meses" no responde a
  ningún gasto real, pero dejaba fuera lo bienal o más espaciado (ITV,
  renovaciones). Se prefirió admitir valores raros a impedir casos reales.
- **Contador − / + en vez de campo libre**: garantiza enteros en todas las
  plataformas sin poner tope. Se descartó la rueda nativa de iOS porque exige una
  lista cerrada (volvería el tope) y en Android y escritorio es una lista larga. A
  la derecha se lee la duración ("2 años y 5 meses") para que 29 se entienda.
- **Consecuencias**: se pierde el selector "desde el mes X"; para cambiar desde un
  mes concreto se abre ese mes y se edita su pago. Se pierde el atajo de crear un
  recurrente con 1 mes ya puesto.

### 2026-12-18 — Gastos periódicos como gasto normal que se repite

Un gasto puntual puede repetirse cada N meses, con N entero positivo. Los
"recurrentes" quedan solo para lo que ocurre todos los meses.

- **Porqué**: un seguro anual se percibe como un gasto que vuelve, no como un
  movimiento mensual. Por dentro comparten el mecanismo de series para no duplicar
  edición, bajas y cambio de año.
- **Sin prorrateo**: repartir el importe por meses registraría pagos que no han
  ocurrido y podría contar dos veces lo ya ahorrado.
- **Consecuencias**: el mes del pago puede salir en exceso; el importe futuro es el
  último conocido; los pagos futuros de un año ya creado cuentan en su total, igual
  que los mensuales. Los ingresos periódicos se dejaron para después.
- **Cada N meses, no una lista cerrada**: la primera versión ofrecía 2, 3, 6, 12 y 24
  y se quedaba corta (por ejemplo, cada 4 meses). Se acepta cualquier entero sin tope:
  0 o vacío es "no se repite" y 1 se guarda como recurrente mensual, para no tener dos
  formas de lo mismo. Meses concretos del año (junio y noviembre) siguen siendo dos
  series anuales.

### 2026-12-17 — Presupuesto continuo en lugar de "extender al año siguiente"

Sustituye a la decisión del 2026-12-16 sobre crear el año siguiente. Al abrir un año
sin ingreso, `ensureBudgetYear` lo continúa desde el último mes con ingreso (ingreso,
moneda, reparto y recurrentes vivos) y lo marca `continued`. Se eliminó
`ExtendBudgetPanel` y la lógica de "fuente de extensión".

- **Porqué**: el usuario no debería tener que hacer nada para empezar un año nuevo;
  el panel era un paso manual que podía olvidarse.
- **Consecuencias**: los cambios de ingreso "desde este mes" y las series nuevas se
  propagan a los años continuados y se detienen en el primero independiente. El
  reparto de Ajustes se aplica desde el mes actual a todos los años existentes y los
  meses pasados guardan el suyo (`budget_months.split`). Las series recurrentes
  guardan revisiones de términos por periodo. Ver
  [`domain-model.md`](./domain-model.md#presupuesto-continuo).

### 2026-12-17 — Borrar todos los datos y estado de la copia en Ajustes

Ajustes muestra cuándo se hizo la última copia y permite borrar todos los datos.
Las series recurrentes se guardan de forma atómica (una transacción).

### 2026-12-16 — Crear el año siguiente desde el actual (sustituida)

Un panel (`ExtendBudgetPanel`) ofrecía crear el presupuesto del año siguiente con el
ingreso y los gastos recurrentes actuales. Sustituida el 2026-12-17 por el
presupuesto continuo.

### 2026-12-16 — Movimientos mensuales y presupuestos automáticos por fecha

Gestión de movimientos del mes con cambios recurrentes por mes y ediciones de un solo
mes. Un movimiento con fecha fuera de cualquier presupuesto crea el de ese año sin
cambiar el año activo (`ensureBudgetForMovement`).

### 2026-12-14 — Ingresos puntuales con reparto propio

Un ingreso puntual se reparte con el reparto del mes o uno propio y no modifica el
ingreso habitual. El reparto en céntimos no pierde ni un céntimo
(`splitOneOffIncome`). Entrada de gastos e ingresos unificada en `TransactionSheet`.

### 2026-12-01 — Avisos de exceso solo con agregados; el ahorro es un objetivo

- La vista anual avisa solo con los totales anuales de cada grupo; nunca por mes.
- Superar el ahorro no es exceso: "Aportado" / "Por aportar", porcentaje real y
  "Extra". Nunca "Restante" negativo.
- `--t-over-strong` `#B4232A` es definitivo.

Decisión explícita del usuario tras revisar la funcionalidad. No reabrir.

### 2026-12-01 — Un único tema visual

No hay modo claro ni oscuro, y el oscuro no es un pendiente. Se quitaron los restos
(`darkModeSelector: false`, sin cabecera de "futuro tema oscuro" en los tokens).

### 2026-09-09 — Sin comentarios en el código

Se quitaron todos los comentarios de `src/`, `index.html` y tsconfig. Solo quedan
directivas (`eslint-disable*`, `@ts-*`, `/// <reference>`). El código se explica con
nombres y funciones pequeñas; el porqué va a `docs/`.

### 2026-09-09 — Despliegue en Netlify; repo público con licencia MIT

Antes: contenedor Docker con nginx en un NAS personal. Ahora: sitio estático en
Netlify (`triada-tcp.netlify.app`) con la misma configuración que TheGuestList (solo
`public/_redirects`). Se quitaron `Dockerfile`, `docker-compose.yml`, `nginx.conf`,
el workflow de Docker y el `Makefile` (solo envolvía scripts de pnpm).

### 2026-09-09 — Solo PWA: fuera Capacitor y la app nativa

Se eliminaron iOS/Android (Capacitor), el adapter SQLite y su runtime. IndexedDB es el
único almacenamiento y la fachada del repositorio pasó a re-exportar el adapter.

- **Porqué**: una PWA instalable cubre el uso real con una sola base de código.
- **Consecuencias**: la importación sigue aceptando copias de la app nativa antigua.
  Las metas `apple-mobile-web-app-*` se quedan (son de la PWA en iOS).

### 2026-09-08 — Rediseño completo (dirección "B+C")

Rediseño por fases (PR1–PR7):

1. Tokens `--t-*`, Space Grotesk local, preset de PrimeVue.
2. Rutas `/year`, `/month`, `/settings`; navegación inferior con botón central;
   guard de presupuesto; Año como pantalla de llegada.
3. `TriadaRing`, `BudgetHero`, `GroupDisplay` en estilo híbrido; `groups.css`.
4. Gasto en hoja inferior con el importe primero; descripción opcional.
5. Reparto configurable, guardado en datos (no en `localStorage`).
6. Tendencia mensual y top 5 categorías solo en la vista Año.
7. SW con aviso de actualización ("Recargar"), recordatorio de copia (30 días,
   posponer 7), atajo "Añadir gasto" en el manifest.

- **Porqué**: la app es un registro de gastos, no un asesor; números y color, sin
  textos de veredicto.
- Diseño visual detallado en [`visual-design.md`](./visual-design.md).

### 2026-03 — Base de la app

Registro de gastos por grupo y categoría, exportación e importación JSON y resumen
anual con navegación por años. Dinero en céntimos enteros desde el principio.
