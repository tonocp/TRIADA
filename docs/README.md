# TRIADA — documentación

Presupuesto personal con la regla 50/30/20: los ingresos se reparten entre
necesidades, deseos y ahorro, y se sigue cómo va cada mes. Vue 3 + TypeScript,
PWA instalable y offline, sin cuentas ni servidor: todo vive en IndexedDB.

| Documento | Contenido |
|---|---|
| [`for-agents.md`](./for-agents.md) | Mapa denso del repo: invariantes, dónde está cada cosa, trampas conocidas. Entrada para un agente. |
| [`product.md`](./product.md) | Qué es y qué no es la app; decisiones de producto cerradas. |
| [`domain-model.md`](./domain-model.md) | Entidades, dinero en céntimos, reparto, ingresos puntuales, gastos recurrentes, presupuesto continuo. |
| [`architecture.md`](./architecture.md) | Capas, fachada del repositorio, rutas y arranque. |
| [`persistence.md`](./persistence.md) | Esquema IndexedDB, transacciones, copia de seguridad y `localStorage`. |
| [`visual-design.md`](./visual-design.md) | Dirección visual, tokens, colores por grupo, componentes. |
| [`pwa-and-deploy.md`](./pwa-and-deploy.md) | Service Worker, instalación, manifest y despliegue en Netlify. |
| [`testing-and-tooling.md`](./testing-and-tooling.md) | TDD, cobertura, Cypress, hooks y comandos. |
| [`decisions.md`](./decisions.md) | Registro cronológico de decisiones de diseño, con su porqué. |

## Mantenimiento

`docs/` se actualiza en el mismo cambio que la funcionalidad que describe. Una
decisión nueva (o que revierte otra) entra en [`decisions.md`](./decisions.md) y,
si cambia una regla, en el documento temático correspondiente. Una trampa
descubierta va a "Trampas conocidas" de [`for-agents.md`](./for-agents.md): el
código no lleva comentarios, así que el porqué vive aquí.
