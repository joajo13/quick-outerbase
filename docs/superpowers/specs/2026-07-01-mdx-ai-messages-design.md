# MDX rendering para los mensajes del AI tab

- **Fecha:** 2026-07-01
- **Estado:** Diseño aprobado (pendiente plan de implementación)
- **Autor:** juan + Claude

## Resumen

Hoy los mensajes del assistant en el AI tab se renderizan como **texto plano** con
`whitespace-pre-wrap` (`AssistantMessage` en `src/components/gui/tabs/chat-tab.tsx:135`).
No se procesa markdown; lo único con tratamiento especial son los fenced code blocks
```sql, que un parser a mano (`parseMessageSegments`, `chat-tab.tsx:46`) manda al
`SqlEditor`.

Queremos que esos mensajes se rendericen con **MDX real** (el modelo puede emitir
componentes JSX), pero acotado a un **catálogo cerrado de componentes** (whitelist) y
**sin ejecutar JS arbitrario**, de forma segura y compatible con el streaming
token-por-token que ya existe.

## Objetivos

- Renderizar markdown estándar en los mensajes del assistant (negritas, itálicas,
  listas, tablas, links, headings, inline code).
- Permitir que el modelo emita un set fijo de componentes ricos: `Chart`,
  `QueryResult`, `SqlBlock`, `Callout`, `Kpi`.
- Garantizar que **no se ejecuta JS** proveniente del modelo (ni expresiones `{...}`,
  ni imports/exports, ni props no-literales).
- No romper el streaming actual ni la UX existente: en el peor caso, degradar al
  render de texto plano de hoy (cero regresión).

## No-objetivos (YAGNI)

- MDX con JSX/JS arbitrario ejecutable (descartado por seguridad; elegimos whitelist).
- Sandbox en iframe/worker (innecesario con catálogo cerrado + sanitización).
- Compilar MDX en cada token durante el streaming.
- MDX en los mensajes del **usuario** (siguen como texto plano en su burbuja).

## Restricción clave: streaming

Los mensajes llegan streameados por SSE (drivers Anthropic/OpenAI/Gemini) y se acumulan
en `parts[]` con una flag `streaming` (`chat-provider.tsx`). MDX **no se puede compilar
a medio cerrar**: `<Chart data='[{"x"...` rompe la compilación. Por eso el renderer tiene
dos estados:

- **`streaming: true`** → render liviano (markdown incremental / texto plano con code
  fences resueltos como hoy). No se compila MDX. Tags a medio escribir se ven crudos.
- **`streaming: false`** (evento `done`) → se compila y sanitiza el MDX una sola vez, y
  se hace el "upgrade" a los componentes ricos. La compilación va en `useMemo` sobre
  `[content, streaming]` para correr exactamente una vez al cerrar.

## Modelo de seguridad

Elegimos MDX real + catálogo cerrado. **Restringir componentes no alcanza**: en MDX una
expresión `<Chart data={fetch('/x')} />` compila a JS y se ejecuta igual. Por eso la
seguridad se logra **sanitizando el AST** antes de evaluar, en capas:

1. **Sanitizador AST (capa principal):** un plugin remark/rehype que, sobre el AST del
   MDX:
   - borra todo nodo de expresión JS (`mdxFlowExpression`, `mdxTextExpression`);
   - borra imports y exports (`mdxjsEsm`);
   - valida que cada tag JSX (`mdxJsxFlowElement`/`mdxJsxTextElement`) esté en la
     whitelist; si no, lo degrada a texto plano;
   - fuerza atributos literales string: descarta `mdxJsxAttributeValueExpression`.

   Resultado: MDX declarativo, sin una sola línea de JS ejecutable.
2. **Catálogo cerrado:** cualquier tag fuera de la whitelist nunca se instancia.
3. **Props con guardas:** cada componente valida su input (`JSON.parse` en try/catch,
   tipos de chart permitidos, límite de filas). Input malformado degrada **ese**
   componente, no el mensaje.

Consecuencia de diseño: los componentes reciben props **como strings** y parsean
internamente. Ej.: `<Chart type="bar" data='[{"x":1,"y":2}]' />`, y `Chart` hace el
`JSON.parse(props.data)`.

## Arquitectura

Módulos nuevos bajo `src/components/gui/tabs/chat-mdx/`:

| Módulo | Responsabilidad |
|--------|-----------------|
| `mdx-catalog.tsx` | Whitelist `{ Chart, QueryResult, SqlBlock, Callout, Kpi }`. Única fuente de verdad de qué puede renderizar el modelo. Cada componente parsea props string con guardas. |
| `mdx-sanitize.ts` | Plugin de sanitización del AST (ver Modelo de seguridad). Testeable sin React. |
| `mdx-renderer.tsx` | Componente público `<MdxRenderer content streaming />`. Compila con `@mdx-js/mdx` `evaluate()` en runtime, pasando el sanitizador como plugin y el catálogo como `components`. Envuelto en error boundary con fallback a texto plano. |
| `mdx-prompt.ts` | Texto de vocabulario para el modelo (doc de cada componente + props + ejemplos), inyectado en `getSystemContent()`. |

Módulos que se tocan:

- `src/components/gui/tabs/chat-tab.tsx` → `AssistantMessage` deja de usar
  `parseMessageSegments` y delega en `<MdxRenderer>`. El `CodeBlock`/`SqlEditor` actual
  se reencarna **dentro** de `<SqlBlock>` del catálogo (se reubica, no se pierde).
- `src/drivers/agent/common.ts` → `getSystemContent()` (línea 82) suma el `mdx-prompt`
  en los branches conversacionales (`option.conversational` y
  `option.conversational && option.agentic`).

Sin cambios en la shape del mensaje (`chat-provider.tsx`): `content` sigue siendo string,
`streaming` ya existe.

## Catálogo v1

| Componente | Props (string) | Render |
|-----------|----------------|--------|
| `Callout` | `type="warn\|info\|tip\|error"` | Bloque destacado con la prosa hija. Presentacional. |
| `Kpi` | `label`, `value`, `hint?` | Métrica destacada. Presentacional. |
| `SqlBlock` | (SQL como hijo o `code`) | Reubica el `CodeBlock` actual: `SqlEditor` readOnly + "Abrir en editor" / "Copiar". |
| `QueryResult` | `data='[...]'`, `columns?` | Grid de resultados. **Reutiliza el grid existente del proyecto** (no lib nueva). Con límite de filas. |
| `Chart` | `type="bar\|line\|pie"`, `data='[...]'`, `x?`, `y?` | Gráfico. **Requiere instalar `recharts`** (no hay lib de charts en el proyecto). |

## Manejo de errores (todo degrada, nada explota)

- Compilación MDX falla → error boundary → fallback al texto crudo actual
  (`whitespace-pre-wrap`). En el peor caso volvés a la UX de hoy.
- Componente individual tira → su try/catch lo reemplaza por un aviso chico o el texto
  original.
- MDX inválido del modelo → mismo camino: fallback a texto.

## Testing

Sobre Jest (`npm test`, ya configurado):

- `mdx-sanitize.ts` → **tests unitarios puros (crítico de seguridad)**: MDX con
  `{fetch()}`, imports/exports, tags no-whitelisted, props-expresión → verificar que
  salen limpios. Va exhaustivo.
- `mdx-renderer.tsx` → Testing Library: markdown normal renderiza; cada componente del
  catálogo monta; MDX inválido cae al fallback; estado streaming vs. final.
- `mdx-catalog.tsx` → cada componente con input válido e inválido (JSON roto degrada solo
  ese componente).

## Plan de implementación (secuenciado)

Cada fase es entregable y testeada por su cuenta.

- **Fase 0 — Infra + markdown seguro.** Instalar `@mdx-js/mdx`; `mdx-sanitize.ts` + tests
  de seguridad; `mdx-renderer.tsx` con fallback. Catálogo vacío = markdown puro
  sanitizado. Ya entrega markdown rendering (negritas, listas, tablas, links).
- **Fase 1 — `Callout` + `Kpi`.** Los más simples. Validan el pipeline end-to-end,
  incluida la instrucción al modelo en `getSystemContent()`.
- **Fase 2 — `SqlBlock`.** Reubicar `CodeBlock`/`SqlEditor`; retirar
  `parseMessageSegments`. Cero pérdida de funcionalidad.
- **Fase 3 — `QueryResult`.** Reutilizar el grid de resultados existente.
- **Fase 4 — `Chart`.** Instalar `recharts`. El más pesado, va último.

## Dependencias nuevas

- `@mdx-js/mdx` (Fase 0) — compilación/evaluación MDX en runtime.
- `recharts` (Fase 4) — biblioteca de charts.
- (Posible) tipos/plugins remark asociados según necesite el sanitizador.

## Decisiones registradas

- **MDX real, no markdown-a-secas ni directivas:** el modelo escribe JSX (`<Chart/>`).
- **Catálogo cerrado (whitelist), no JSX abierto:** seguridad por diseño.
- **Seguridad por sanitización del AST, no solo por whitelist de componentes:** las
  expresiones `{...}` se ejecutarían igual; hay que strippearlas.
- **Props como literales string:** consecuencia de matar las expresiones JS.
- **Streaming: markdown mientras llega, MDX al cerrar:** no compilar por token.
- **`recharts` para charts, reutilizar grid propio para tablas.**
