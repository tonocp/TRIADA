# Registro de decisiones

Una entrada por decisión, la más reciente arriba. Si una decisión sustituye a otra,
se dice y se enlaza; la antigua no se borra.

Formato: **fecha — decisión.** Contexto y porqué. Consecuencias.

---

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
