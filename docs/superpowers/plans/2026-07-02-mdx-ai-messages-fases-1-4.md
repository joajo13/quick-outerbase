# MDX en el AI tab — Fases 1-4 (catálogo de componentes) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Poblar el catálogo de componentes MDX que el modelo puede emitir en el chat: `Callout`, `Kpi`, `SqlBlock`, `QueryResult`, `Chart`. Incluye instruir al modelo (system prompt) para que los use.

**Architecture:** Cada componente vive en su archivo bajo `src/components/gui/tabs/chat-mdx/`, se registra en `makeMdxComponents(dialect)` y su nombre en `CATALOG_NAMES` (mdx-catalog.tsx). Un nuevo `mdx-prompt.ts` describe el catálogo al modelo y se inyecta en `getSystemContent` (common.ts). La infra de Fase 0 (sanitizador, renderer, streaming, fallback) NO cambia — solo se agregan entradas al catálogo.

**Tech Stack:** React 19, Next 15.4.10, TS 5, Tailwind 4, Jest (next/jest), `@mdx-js/mdx`. Nueva dependencia (Fase 4): `recharts@^3` (soporta React 19).

## Global Constraints

- **Props de componentes = literales STRING.** El sanitizador (Fase 0) elimina toda expresión `{...}`. Los componentes reciben props string y parsean internamente (ej. `data`/`headers`/`rows` como JSON en un atributo string; `JSON.parse` en try/catch). NUNCA `data={[...]}`.
- **Los componentes NO hacen spread de props al DOM** (evita colar atributos arbitrarios como `onClick="..."`). Leen props explícitos. Excepción ya existente: el `a` override (con href sanitizado).
- **Todo degrada, nada explota.** Un prop malformado (JSON inválido) degrada ESE componente a un aviso chico o texto, nunca tira. La infra ya cae a texto plano si la compilación MDX falla.
- **No romper Fase 0:** sanitizador, renderer, streaming y el bloque SQL del code fence siguen igual. Sumar a `CATALOG_NAMES` habilita los tags nuevos; nada se quita.
- **Registrar en el prompt lo que existe:** `mdx-prompt.ts` describe solo componentes ya en el catálogo (no instruir al modelo a emitir un tag que aún no existe).
- Stack fijo (no cambiar versiones de React/Next/Tailwind/TS). Comentarios/UI en español. Commits: conventional commits en español.

## Interfaces compartidas (referencia entre tareas)

- `mdx-catalog.tsx` (existe): `makeMdxComponents(dialect: SupportedDialect): Record<string, React.ComponentType<any>>` y `CATALOG_NAMES: Set<string>`. Cada tarea agrega entradas a ambos.
- `mdx-prompt.ts` (Task 1 lo crea): `export const MDX_COMPONENTS_PROMPT: string`. Cada tarea le agrega la doc de su componente.
- Componentes nuevos (cada uno en su archivo): `Callout`, `Kpi` (Task 1); `SqlBlock` (Task 2); `QueryResult` (Task 3); `Chart` (Task 4).

---

## Task 1 — Fase 1: `mdx-prompt` + `Callout` + `Kpi`

**Files:**
- Create: `src/components/gui/tabs/chat-mdx/callout.tsx`
- Create: `src/components/gui/tabs/chat-mdx/kpi.tsx`
- Create: `src/components/gui/tabs/chat-mdx/mdx-prompt.ts`
- Create: `src/components/gui/tabs/chat-mdx/callout.test.tsx`
- Create: `src/components/gui/tabs/chat-mdx/kpi.test.tsx`
- Modify: `src/components/gui/tabs/chat-mdx/mdx-catalog.tsx`
- Modify: `src/drivers/agent/common.ts` (inyectar el prompt)

**Interfaces:**
- Produces: `Callout({ type?, title?, children })`, `Kpi({ label, value, hint? })`, `MDX_COMPONENTS_PROMPT`.

- [ ] **Step 1: Tests de Callout y Kpi (RED)**

Create `src/components/gui/tabs/chat-mdx/callout.test.tsx`:
```tsx
/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { Callout } from "./callout";

test("renderiza el contenido y un rol de nota", () => {
  render(<Callout type="warn">cuidado acá</Callout>);
  expect(screen.getByText("cuidado acá")).toBeInTheDocument();
});

test("muestra el title cuando se pasa", () => {
  render(<Callout type="info" title="Nota">cuerpo</Callout>);
  expect(screen.getByText("Nota")).toBeInTheDocument();
  expect(screen.getByText("cuerpo")).toBeInTheDocument();
});

test("type inválido cae a 'info' sin romper", () => {
  render(<Callout type={"bogus" as never}>x</Callout>);
  expect(screen.getByText("x")).toBeInTheDocument();
});
```

Create `src/components/gui/tabs/chat-mdx/kpi.test.tsx`:
```tsx
/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { Kpi } from "./kpi";

test("renderiza label y value", () => {
  render(<Kpi label="Usuarios" value="1.234" />);
  expect(screen.getByText("Usuarios")).toBeInTheDocument();
  expect(screen.getByText("1.234")).toBeInTheDocument();
});

test("muestra el hint cuando se pasa", () => {
  render(<Kpi label="Ventas" value="100" hint="último mes" />);
  expect(screen.getByText("último mes")).toBeInTheDocument();
});
```

- [ ] **Step 2: Correr y ver fallar** — `npm test -- callout kpi` → FAIL ("Cannot find module").

- [ ] **Step 3: Implementar `Callout`**

Create `src/components/gui/tabs/chat-mdx/callout.tsx`:
```tsx
"use client";
import {
  Info,
  WarningCircle,
  Lightbulb,
  XCircle,
} from "@phosphor-icons/react";
import { ReactNode } from "react";

type CalloutType = "info" | "warn" | "tip" | "error";

// Estilo + ícono por tipo. Un type desconocido cae a "info".
const VARIANTS: Record<
  CalloutType,
  { icon: typeof Info; className: string }
> = {
  info: {
    icon: Info,
    className:
      "border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-100",
  },
  warn: {
    icon: WarningCircle,
    className:
      "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100",
  },
  tip: {
    icon: Lightbulb,
    className:
      "border-green-300 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950 dark:text-green-100",
  },
  error: {
    icon: XCircle,
    className:
      "border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100",
  },
};

export function Callout({
  type,
  title,
  children,
}: {
  type?: string;
  title?: string;
  children?: ReactNode;
}) {
  const key = (type ?? "info") as CalloutType;
  const variant = VARIANTS[key] ?? VARIANTS.info;
  const Icon = variant.icon;
  return (
    <div
      className={`my-2 flex gap-2 rounded-panel border p-3 text-sm ${variant.className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" weight="fill" />
      <div className="min-w-0">
        {title ? <div className="mb-0.5 font-medium">{title}</div> : null}
        <div className="min-w-0 [&_p]:my-0">{children}</div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Implementar `Kpi`**

Create `src/components/gui/tabs/chat-mdx/kpi.tsx`:
```tsx
"use client";

export function Kpi({
  label,
  value,
  hint,
}: {
  label?: string;
  value?: string;
  hint?: string;
}) {
  return (
    <div className="my-2 inline-flex min-w-[120px] flex-col rounded-panel border bg-neutral-50 p-3 dark:bg-neutral-950">
      <span className="text-xs opacity-70">{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      {hint ? <span className="text-xs opacity-60">{hint}</span> : null}
    </div>
  );
}
```

- [ ] **Step 5: Crear `mdx-prompt.ts`**

Create `src/components/gui/tabs/chat-mdx/mdx-prompt.ts`:
```ts
// Vocabulario de componentes MDX que el modelo puede emitir en el chat.
// Se inyecta en el system prompt (getSystemContent). Importante: los atributos
// van como STRINGS literales (el sanitizador elimina expresiones {…}); los que
// llevan datos estructurados (headers/rows/data) los reciben como JSON dentro
// del string. Describir SOLO los componentes que existen en el catálogo.
export const MDX_COMPONENTS_PROMPT = [
  "Además de markdown, podés usar estos componentes (escribilos como JSX, con atributos entre comillas):",
  '- <Callout type="info|warn|tip|error" title="opcional">texto markdown</Callout> — para destacar una nota, advertencia o tip.',
  '- <Kpi label="etiqueta" value="valor" hint="opcional" /> — para resaltar una métrica.',
  "No uses expresiones {…} en los atributos (solo strings). No inventes otros componentes.",
].join("\n");
```

- [ ] **Step 6: Registrar en el catálogo**

In `src/components/gui/tabs/chat-mdx/mdx-catalog.tsx`:
- Add imports at top: `import { Callout } from "./callout";` and `import { Kpi } from "./kpi";`
- Change `CATALOG_NAMES` (line 8) to:
```ts
export const CATALOG_NAMES = new Set<string>(["Callout", "Kpi"]);
```
- In `makeMdxComponents`'s returned object (after the `a` entry), add:
```tsx
    Callout: (props: { type?: string; title?: string; children?: React.ReactNode }) => (
      <Callout {...props} />
    ),
    Kpi: (props: { label?: string; value?: string; hint?: string }) => (
      <Kpi {...props} />
    ),
```
(These spreads pass only the typed props the sanitizer allowed through — all string literals or markdown children — into components that read them explicitly and never forward them to the DOM.)

- [ ] **Step 7: Inyectar el prompt en `common.ts`**

In `src/drivers/agent/common.ts`:
- Add import at top: `import { MDX_COMPONENTS_PROMPT } from "@/components/gui/tabs/chat-mdx/mdx-prompt";`
- Inside `getSystemContent`, in the SQL case, add the MDX guidance to the conversational branches. After the existing `if (option.conversational && option.agentic) { guidance.push("...run_query...") }` push and the `else if (option.conversational) { ... }` push (i.e. so it applies whenever `option.conversational` is true), add — right before the final `return guidance.join(" ");`:
```ts
    if (option.conversational) {
      guidance.push(MDX_COMPONENTS_PROMPT);
    }
```
Do NOT change the DynamoDB branch or the non-conversational (`selected` / "only SQL") branches.

- [ ] **Step 8: Correr tests + typecheck (GREEN)**

Run: `npm test -- callout kpi` → PASS. Then `npx tsc --noEmit --skipLibCheck` → no errors.

- [ ] **Step 9: Integración — el catálogo whitelistea y renderiza**

Add to `src/components/gui/tabs/chat-mdx/mdx-renderer.test.tsx` a test that a whitelisted component renders through the full pipeline:
```tsx
test("renderiza un componente whitelisted (Callout) al cerrar el stream", async () => {
  render(
    <MdxRenderer content={'<Callout type="tip">probando</Callout>'} dialect={dialect} />
  );
  await waitFor(() => expect(screen.getByText("probando")).toBeInTheDocument());
});
```
Run: `npm test -- mdx-renderer` → PASS.

- [ ] **Step 10: Commit**
```bash
git add src/components/gui/tabs/chat-mdx/callout.tsx src/components/gui/tabs/chat-mdx/kpi.tsx src/components/gui/tabs/chat-mdx/mdx-prompt.ts src/components/gui/tabs/chat-mdx/callout.test.tsx src/components/gui/tabs/chat-mdx/kpi.test.tsx src/components/gui/tabs/chat-mdx/mdx-catalog.tsx src/components/gui/tabs/chat-mdx/mdx-renderer.test.tsx src/drivers/agent/common.ts
git commit -m "feat(ai): componentes MDX Callout y Kpi + vocabulario en el system prompt"
```

---

## Task 2 — Fase 2: `SqlBlock`

**Files:**
- Modify: `src/components/gui/tabs/chat-mdx/mdx-catalog.tsx` (add SqlBlock + name)
- Modify: `src/components/gui/tabs/chat-mdx/mdx-prompt.ts` (add doc)
- Modify: `src/components/gui/tabs/chat-mdx/mdx-renderer.test.tsx` (integration test)

**Interfaces:**
- Consumes: `SqlCodeBlock` (from `./sql-code-block`, already imported in mdx-catalog).
- Produces: `<SqlBlock sql="...">` renders the read-only SQL editor + buttons.

`SqlBlock` is a thin wrapper over the existing `SqlCodeBlock`, so it lives directly in the catalog (no new component file). It reads the SQL from the `sql` prop (string) or, as a fallback, from its text children.

- [ ] **Step 1: Integration test (RED)**

Add to `mdx-renderer.test.tsx`:
```tsx
test("renderiza <SqlBlock sql=...> con el SQL provisto", async () => {
  render(
    <MdxRenderer content={'<SqlBlock sql="SELECT 1" />'} dialect={dialect} />
  );
  // SqlCodeBlock monta el editor read-only + botón "Abrir en editor".
  await waitFor(() =>
    expect(screen.getByText("Abrir en editor")).toBeInTheDocument()
  );
});
```
Run: `npm test -- mdx-renderer` → the new test FAILS (SqlBlock not whitelisted yet → unwrapped, no button).

- [ ] **Step 2: Registrar `SqlBlock` en el catálogo**

In `mdx-catalog.tsx`:
- Update `CATALOG_NAMES`:
```ts
export const CATALOG_NAMES = new Set<string>(["Callout", "Kpi", "SqlBlock"]);
```
- In `makeMdxComponents`'s returned object, add (uses `dialect` from closure):
```tsx
    SqlBlock: (props: { sql?: string; children?: React.ReactNode }) => (
      <SqlCodeBlock
        code={String(props.sql ?? props.children ?? "").trim()}
        dialect={dialect}
      />
    ),
```

- [ ] **Step 3: Doc en el prompt**

In `mdx-prompt.ts`, add this line to the array (before the closing "No uses expresiones…" line):
```ts
  '- <SqlBlock sql="SELECT ..." /> — para mostrar una query SQL propuesta (read-only, con botón para abrirla en el editor). Para SQL largo o multilínea, usá un bloque ```sql en su lugar.',
```

- [ ] **Step 4: GREEN + typecheck**
Run: `npm test -- mdx-renderer` → PASS. `npx tsc --noEmit --skipLibCheck` → no errors.

- [ ] **Step 5: Commit**
```bash
git add src/components/gui/tabs/chat-mdx/mdx-catalog.tsx src/components/gui/tabs/chat-mdx/mdx-prompt.ts src/components/gui/tabs/chat-mdx/mdx-renderer.test.tsx
git commit -m "feat(ai): componente MDX SqlBlock (envuelve el editor SQL read-only)"
```

---

## Task 3 — Fase 3: `QueryResult`

**Files:**
- Create: `src/components/gui/tabs/chat-mdx/result-grid.tsx` (extrae `formatCell` + `MAX_GRID_ROWS` + `ResultGridTable`)
- Create: `src/components/gui/tabs/chat-mdx/query-result.tsx`
- Create: `src/components/gui/tabs/chat-mdx/query-result.test.tsx`
- Modify: `src/components/gui/tabs/chat-tool-call-card.tsx` (importar `formatCell`/`MAX_GRID_ROWS` desde `result-grid` — DRY, sin duplicar)
- Modify: `src/components/gui/tabs/chat-mdx/mdx-catalog.tsx`
- Modify: `src/components/gui/tabs/chat-mdx/mdx-prompt.ts`

**Interfaces:**
- Produces: `ResultGridTable({ headers, rows, rowCount?, durationMs? })`, `formatCell(v)`, `MAX_GRID_ROWS`, `QueryResult({ headers?, rows?, rowCount? })`.

- [ ] **Step 1: Tests de QueryResult (RED)**

Create `src/components/gui/tabs/chat-mdx/query-result.test.tsx`:
```tsx
/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { QueryResult } from "./query-result";

test("parsea headers/rows JSON y renderiza una tabla", () => {
  render(
    <QueryResult headers='["id","nombre"]' rows='[[1,"ana"],[2,"beto"]]' />
  );
  expect(screen.getByText("id")).toBeInTheDocument();
  expect(screen.getByText("nombre")).toBeInTheDocument();
  expect(screen.getByText("ana")).toBeInTheDocument();
  expect(screen.getByText("beto")).toBeInTheDocument();
});

test("JSON inválido degrada a un aviso, no rompe", () => {
  render(<QueryResult headers='[oops' rows='nope' />);
  expect(screen.getByText(/no se pudo/i)).toBeInTheDocument();
});

test("null se muestra como NULL", () => {
  render(<QueryResult headers='["x"]' rows='[[null]]' />);
  expect(screen.getByText("NULL")).toBeInTheDocument();
});
```

- [ ] **Step 2: Correr y ver fallar** — `npm test -- query-result` → FAIL.

- [ ] **Step 3: Crear `result-grid.tsx`** (extrae la lógica de `chat-tool-call-card.tsx`)

Create `src/components/gui/tabs/chat-mdx/result-grid.tsx`:
```tsx
"use client";

// Cantidad máxima de filas que mostramos en la mini-grilla read-only.
export const MAX_GRID_ROWS = 100;

// Formatea una celda para mostrarla como texto (null, blobs, objetos, strings largas).
export function formatCell(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (value instanceof Uint8Array || value instanceof ArrayBuffer) return "[blob]";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  const s = String(value);
  return s.length > 200 ? s.slice(0, 200) + "…" : s;
}

// Tabla read-only liviana (no virtualizada) para resultados chicos embebidos.
export function ResultGridTable({
  headers,
  rows,
  rowCount,
  durationMs,
}: {
  headers: string[];
  rows: unknown[][];
  rowCount?: number;
  durationMs?: number | null;
}) {
  const shown = rows.slice(0, MAX_GRID_ROWS);
  const total = rowCount ?? rows.length;
  return (
    <div className="my-2 overflow-hidden rounded-panel border">
      <div className="max-h-[300px] overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 bg-neutral-50 dark:bg-neutral-950">
            <tr>
              {headers.map((h, i) => (
                <th key={i} className="border-b px-2 py-1 text-left font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, ri) => (
              <tr key={ri} className="odd:bg-neutral-50/50 dark:odd:bg-neutral-900/50">
                {row.map((cell, ci) => (
                  <td key={ci} className="border-b px-2 py-1 align-top">
                    {formatCell(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="border-t bg-neutral-50 px-2 py-1 text-xs opacity-70 dark:bg-neutral-950">
        {total} fila{total === 1 ? "" : "s"}
        {rows.length > MAX_GRID_ROWS ? ` (mostrando ${MAX_GRID_ROWS})` : ""}
        {durationMs != null ? ` · ${durationMs} ms` : ""}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Crear `query-result.tsx`**

Create `src/components/gui/tabs/chat-mdx/query-result.tsx`:
```tsx
"use client";
import { ResultGridTable } from "./result-grid";

// Parsea de forma segura un atributo string que debería contener JSON.
function parseJson<T>(raw: string | undefined): T | null {
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function QueryResult({
  headers,
  rows,
  rowCount,
}: {
  headers?: string;
  rows?: string;
  rowCount?: string;
}) {
  const parsedHeaders = parseJson<unknown[]>(headers);
  const parsedRows = parseJson<unknown[][]>(rows);

  if (!Array.isArray(parsedHeaders) || !Array.isArray(parsedRows)) {
    return (
      <div className="my-2 rounded-panel border border-red-300 bg-red-50 p-2 text-xs text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
        No se pudo mostrar el resultado (headers/rows inválidos).
      </div>
    );
  }

  const count = rowCount != null ? Number(rowCount) : undefined;
  return (
    <ResultGridTable
      headers={parsedHeaders.map((h) => String(h))}
      rows={parsedRows}
      rowCount={Number.isFinite(count) ? count : undefined}
    />
  );
}
```

- [ ] **Step 5: DRY en `chat-tool-call-card.tsx`**

In `src/components/gui/tabs/chat-tool-call-card.tsx`:
- Delete the local `const MAX_GRID_ROWS = 100;` (line 40) and the local `function formatCell(...)` (lines 42-54).
- Add import near the other imports: `import { formatCell, MAX_GRID_ROWS } from "./chat-mdx/result-grid";`
- Leave the existing `ResultGrid` component in this file as-is otherwise (it keeps using the now-imported `formatCell`/`MAX_GRID_ROWS`). Verify with typecheck.

- [ ] **Step 6: Registrar en catálogo + prompt**

In `mdx-catalog.tsx`:
- Add import: `import { QueryResult } from "./query-result";`
- `CATALOG_NAMES` → add `"QueryResult"`.
- In `makeMdxComponents` returned object, add:
```tsx
    QueryResult: (props: { headers?: string; rows?: string; rowCount?: string }) => (
      <QueryResult {...props} />
    ),
```

In `mdx-prompt.ts`, add before the closing line:
```ts
  '- <QueryResult headers=\'["col1","col2"]\' rows=\'[["a",1],["b",2]]\' rowCount="2" /> — para mostrar filas como tabla. headers y rows van como JSON válido dentro del atributo string.',
```

- [ ] **Step 7: GREEN + typecheck + integración**
Run: `npm test -- query-result` → PASS. `npx tsc --noEmit --skipLibCheck` → no errors (confirms the chat-tool-call-card import works). Add + run one integration test in `mdx-renderer.test.tsx`:
```tsx
test("renderiza <QueryResult> como tabla al cerrar el stream", async () => {
  render(
    <MdxRenderer content={'<QueryResult headers=\'["id"]\' rows=\'[[7]]\' />'} dialect={dialect} />
  );
  await waitFor(() => expect(screen.getByText("id")).toBeInTheDocument());
  expect(screen.getByText("7")).toBeInTheDocument();
});
```

- [ ] **Step 8: Commit**
```bash
git add src/components/gui/tabs/chat-mdx/result-grid.tsx src/components/gui/tabs/chat-mdx/query-result.tsx src/components/gui/tabs/chat-mdx/query-result.test.tsx src/components/gui/tabs/chat-tool-call-card.tsx src/components/gui/tabs/chat-mdx/mdx-catalog.tsx src/components/gui/tabs/chat-mdx/mdx-prompt.ts src/components/gui/tabs/chat-mdx/mdx-renderer.test.tsx
git commit -m "feat(ai): componente MDX QueryResult + grilla read-only compartida"
```

---

## Task 4 — Fase 4: `Chart` (recharts)

**Files:**
- Modify: `package.json` (add `recharts@^3`)
- Modify: `jest.config.ts` (transpilar la constelación ESM de recharts/d3 si hace falta)
- Create: `src/components/gui/tabs/chat-mdx/chart.tsx`
- Create: `src/components/gui/tabs/chat-mdx/chart.test.tsx`
- Modify: `src/components/gui/tabs/chat-mdx/mdx-catalog.tsx`
- Modify: `src/components/gui/tabs/chat-mdx/mdx-prompt.ts`

**Interfaces:**
- Produces: `Chart({ type?, data?, x?, y? })` — renders a bar/line/pie chart from JSON data.

- [ ] **Step 1: Instalar recharts**
Run: `npm install recharts@^3`
Expected: `recharts` added to `dependencies` (resolves to 3.x, supports React 19).

- [ ] **Step 2: Tests de Chart (RED)**

Create `src/components/gui/tabs/chat-mdx/chart.test.tsx`:
```tsx
/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { Chart } from "./chart";

// recharts usa ResponsiveContainer (mide el contenedor con ResizeObserver, que
// jsdom no implementa). Lo stubeamos para que el chart tenga dimensiones.
beforeAll(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

test("con data válida renderiza un contenedor de chart (no el fallback de error)", () => {
  const { container } = render(
    <Chart type="bar" data='[{"name":"Ene","value":10},{"name":"Feb","value":20}]' x="name" y="value" />
  );
  expect(screen.queryByText(/no se pudo/i)).not.toBeInTheDocument();
  expect(container.querySelector(".recharts-responsive-container")).toBeTruthy();
});

test("data inválida degrada a un aviso, no rompe", () => {
  render(<Chart type="bar" data="nope" />);
  expect(screen.getByText(/no se pudo/i)).toBeInTheDocument();
});

test("type desconocido cae a bar sin romper", () => {
  render(<Chart type="bogus" data='[{"name":"a","value":1}]' x="name" y="value" />);
  expect(screen.queryByText(/no se pudo/i)).not.toBeInTheDocument();
});
```

- [ ] **Step 3: Correr y ver fallar** — `npm test -- chart` → FAIL. If it fails with an ESM error inside `node_modules` (recharts/d3-* are ESM), proceed to Step 4's Jest config note; otherwise the failure is "Cannot find module './chart'".

- [ ] **Step 4: (si hace falta) transpilar recharts en Jest**

Only if Step 3 produced "Cannot use import statement outside a module" pointing at recharts/d3/victory-vector/etc.: in `jest.config.ts`, add the offending package prefixes to the `transformIgnorePatterns` negative-lookahead array (same mechanism as the mdx constellation), e.g. append `"recharts", "d3-.*", "victory-.*", "internmap", "delaunator", "robust-predicates"`. Re-run and add any further missing package the error names. (If Step 3 failed only with "Cannot find module './chart'", skip this step.)

- [ ] **Step 5: Implementar `Chart`**

Create `src/components/gui/tabs/chat-mdx/chart.tsx`:
```tsx
"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type ChartType = "bar" | "line" | "pie";
const TYPES = new Set<ChartType>(["bar", "line", "pie"]);

// Paleta fija (evita depender de theme runtime). Suficiente para charts de chat.
const COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#a855f7", "#14b8a6"];

function parseData(raw: string | undefined): Record<string, unknown>[] | null {
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function Chart({
  type,
  data,
  x,
  y,
}: {
  type?: string;
  data?: string;
  x?: string;
  y?: string;
}) {
  const parsed = parseData(data);
  if (!parsed || parsed.length === 0) {
    return (
      <div className="my-2 rounded-panel border border-red-300 bg-red-50 p-2 text-xs text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
        No se pudo mostrar el gráfico (data inválida).
      </div>
    );
  }

  const kind = (TYPES.has(type as ChartType) ? type : "bar") as ChartType;
  const xKey = x ?? "name";
  const yKey = y ?? "value";

  return (
    <div className="my-2 h-64 w-full rounded-panel border p-2">
      <ResponsiveContainer width="100%" height="100%">
        {kind === "line" ? (
          <LineChart data={parsed}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey={xKey} fontSize={11} />
            <YAxis fontSize={11} />
            <Tooltip />
            <Line type="monotone" dataKey={yKey} stroke={COLORS[0]} dot={false} />
          </LineChart>
        ) : kind === "pie" ? (
          <PieChart>
            <Tooltip />
            <Pie data={parsed} dataKey={yKey} nameKey={xKey} outerRadius="80%" label>
              {parsed.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
          </PieChart>
        ) : (
          <BarChart data={parsed}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey={xKey} fontSize={11} />
            <YAxis fontSize={11} />
            <Tooltip />
            <Bar dataKey={yKey} fill={COLORS[0]} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
```

- [ ] **Step 6: Registrar en catálogo + prompt**

In `mdx-catalog.tsx`:
- Add import: `import { Chart } from "./chart";`
- `CATALOG_NAMES` → add `"Chart"`.
- In `makeMdxComponents` returned object, add:
```tsx
    Chart: (props: { type?: string; data?: string; x?: string; y?: string }) => (
      <Chart {...props} />
    ),
```

In `mdx-prompt.ts`, add before the closing line:
```ts
  '- <Chart type="bar|line|pie" data=\'[{"name":"Ene","value":10}]\' x="name" y="value" /> — para graficar datos. data va como JSON (array de objetos) dentro del atributo string; x/y son los nombres de las claves.',
```

- [ ] **Step 7: GREEN + typecheck**
Run: `npm test -- chart` → PASS. `npx tsc --noEmit --skipLibCheck` → no errors.

- [ ] **Step 8: Commit**
```bash
git add package.json package-lock.json jest.config.ts src/components/gui/tabs/chat-mdx/chart.tsx src/components/gui/tabs/chat-mdx/chart.test.tsx src/components/gui/tabs/chat-mdx/mdx-catalog.tsx src/components/gui/tabs/chat-mdx/mdx-prompt.ts
git commit -m "feat(ai): componente MDX Chart con recharts (bar/line/pie)"
```

---

## Self-Review (autor del plan)

**Spec coverage:** Callout+Kpi (Task 1), SqlBlock (Task 2), QueryResult (Task 3), Chart (Task 4) — los 5 componentes del catálogo del spec. `mdx-prompt` + inyección en `getSystemContent` (Task 1, expandido por fase) cubre "instruir al modelo". ✓

**Placeholder scan:** todo el código está completo. La única rama condicional (Step 4 de Task 4, config Jest para recharts) es troubleshooting real y acotado, no un placeholder — depende de si recharts/d3 rompen en Jest, con instrucción concreta de qué agregar.

**Type consistency:** `makeMdxComponents`/`CATALOG_NAMES` extendidos consistentemente en las 4 tareas; `ResultGridTable`/`formatCell`/`MAX_GRID_ROWS` (Task 3) usados por `QueryResult` y `chat-tool-call-card`; `MDX_COMPONENTS_PROMPT` creado en Task 1 y ampliado después. Props siempre `string`. ✓

**Riesgos:**
- Task 4: recharts trae d3 (ESM) → puede requerir extender `transformIgnorePatterns` (Step 4 lo cubre). recharts en jsdom necesita stub de `ResizeObserver` (incluido en el test).
- Seguridad: los componentes leen props explícitos y no forwardean props arbitrarios al DOM; `QueryResult`/`Chart` parsean JSON en try/catch. El review debe confirmar que ningún componente hace `dangerouslySetInnerHTML` ni spread al DOM.
