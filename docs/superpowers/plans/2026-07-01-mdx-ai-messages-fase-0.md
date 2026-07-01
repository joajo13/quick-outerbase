# MDX en mensajes del AI tab — Fase 0 (infra + markdown seguro) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Renderizar los mensajes del assistant con MDX compilado en runtime, sanitizando el AST para que nunca se ejecute JS del modelo, y con fallback a texto plano — sin agregar todavía componentes del catálogo (markdown puro + SQL como hoy).

**Architecture:** Un módulo `chat-mdx/` con tres piezas de una sola responsabilidad: `mdx-sanitize.ts` (limpia el AST del MDX, sin dependencias ESM, testeable puro), `mdx-catalog.tsx` (overrides de markdown + code SQL; whitelist de componentes vacía en Fase 0), y `mdx-renderer.tsx` (compila con `@mdx-js/mdx` `evaluate()` cuando el mensaje deja de streamear, con error boundary y fallback a texto). `AssistantMessage` delega en `<MdxRenderer>`.

**Tech Stack:** React 19, Next.js 15.4.10, TypeScript 5, Tailwind 4, Jest (next/jest + SWC) con `@testing-library/react`. Nueva dependencia: `@mdx-js/mdx`.

## Global Constraints

- Stack fijo: React 19.0.0, Next 15.4.10, Tailwind 4.0.0, TS 5. No cambiar versiones.
- **Nunca ejecutar JS proveniente del modelo:** sin expresiones `{...}`, sin imports/exports, sin props no-literales. La garantía vive en la sanitización del AST.
- **Props de componentes como literales string** (no `{...}`). (Aplica desde Fase 1; en Fase 0 no hay componentes del modelo aún.)
- **Streaming:** no compilar MDX por token. Mientras `streaming: true` → texto plano. Al `streaming: false` → compilar una sola vez.
- **Todo degrada a texto plano:** si la compilación o un componente falla, se cae al render `whitespace-pre-wrap` actual. Cero regresión.
- Catálogo de componentes del modelo en Fase 0: **vacío** (`CATALOG_NAMES` sin entradas). Solo markdown estándar + el bloque SQL de hoy.
- Idioma de comentarios/UI: español (seguir el estilo del repo).
- Commits: conventional commits en español, estilo `feat(ai): ...`.

---

## File Structure

- `src/components/gui/tabs/chat-mdx/mdx-sanitize.ts` — plugin remark de sanitización del AST. Sin deps ESM (tipos mínimos a mano) para testear puro.
- `src/components/gui/tabs/chat-mdx/mdx-sanitize.test.ts` — tests unitarios puros (crítico de seguridad).
- `src/components/gui/tabs/chat-mdx/sql-code-block.tsx` — `SqlCodeBlock` + `SQL_LANGS`, movidos desde `chat-tab.tsx` (reutilizados por el override de `code`).
- `src/components/gui/tabs/chat-mdx/mdx-catalog.tsx` — `makeMdxComponents(dialect)` (overrides de markdown + code SQL) y `CATALOG_NAMES` (vacío en Fase 0).
- `src/components/gui/tabs/chat-mdx/mdx-renderer.tsx` — `<MdxRenderer content streaming dialect />`.
- `src/components/gui/tabs/chat-mdx/mdx-renderer.test.tsx` — tests de integración (jsdom).
- `src/components/gui/tabs/chat-tab.tsx` — `AssistantMessage` usa `<MdxRenderer>`; se le quita `parseMessageSegments`, `CodeBlock`, `SQL_LANGS` (movidos).
- `jest.config.ts` — extender `transformIgnorePatterns` con la constelación ESM de MDX.
- `package.json` — añade `@mdx-js/mdx`.

---

## Task 1: Setup — dependencia, config de Jest ESM y smoke test

**Files:**
- Modify: `package.json` (dependencies)
- Modify: `jest.config.ts:31-33` (transformIgnorePatterns)
- Create: `src/components/gui/tabs/chat-mdx/mdx-smoke.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `@mdx-js/mdx` importable en tests; carpeta `chat-mdx/` creada.

- [ ] **Step 1: Instalar la dependencia**

Run:
```bash
npm install @mdx-js/mdx@^3
```
Expected: se agrega `@mdx-js/mdx` a `dependencies` en `package.json`.

- [ ] **Step 2: Escribir el smoke test (falla por ESM sin transpilar)**

Create `src/components/gui/tabs/chat-mdx/mdx-smoke.test.ts`:
```ts
import { evaluate } from "@mdx-js/mdx";
import * as runtime from "react/jsx-runtime";

// Smoke: @mdx-js/mdx (ESM puro) debe poder importarse y compilar bajo Jest.
// Si transformIgnorePatterns no incluye la constelación MDX, este test falla
// con "Cannot use import statement outside a module".
test("evaluate compila un MDX mínimo", async () => {
  const mod = await evaluate("# hola", { ...runtime });
  expect(typeof mod.default).toBe("function");
});
```

- [ ] **Step 3: Correr el test y verlo fallar por ESM**

Run: `npm test -- mdx-smoke`
Expected: FAIL con `Cannot use import statement outside a module` (o similar), apuntando a un paquete dentro de `node_modules` (micromark/unist/etc.).

- [ ] **Step 4: Extender `transformIgnorePatterns` en `jest.config.ts`**

Reemplazar el bloque actual (`jest.config.ts:31-33`):
```ts
  c.transformIgnorePatterns = [
    "/node_modules/(?!(lucia)|(oslo)|(arctic)|(@lucia-auth)|(@t3-oss))",
  ];
```
por:
```ts
  // La constelación de @mdx-js/mdx (unified/micromark/mdast/hast/estree) es ESM
  // puro; hay que transpilarla con SWC en Jest. Usamos prefijos con wildcard
  // para cubrir la familia sin enumerar cada paquete transitivo.
  c.transformIgnorePatterns = [
    "/node_modules/(?!(" +
      [
        "lucia", "oslo", "arctic", "@lucia-auth", "@t3-oss",
        "@mdx-js/.*", "unified", "unist-util-.*", "mdast-util-.*", "mdast",
        "micromark.*", "remark-.*", "rehype-.*", "hast-util-.*", "hastscript",
        "vfile.*", "estree-util-.*", "property-information",
        "space-separated-tokens", "comma-separated-tokens",
        "decode-named-character-reference", "character-entities.*",
        "bail", "trough", "is-plain-obj", "zwitch", "devlop", "ccount",
        "escape-string-regexp", "markdown-table", "longest-streak",
        "stringify-entities", "html-void-elements", "html-url-attributes",
      ].join("|") +
      "))",
  ];
```

- [ ] **Step 5: Correr el smoke test y verlo pasar**

Run: `npm test -- mdx-smoke`
Expected: PASS.
Nota de troubleshooting: si aparece `Cannot use import statement outside a module` para un paquete no listado, agregar su nombre (o prefijo `.*`) al array de arriba y repetir.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json jest.config.ts src/components/gui/tabs/chat-mdx/mdx-smoke.test.ts
git commit -m "chore(ai): agrega @mdx-js/mdx y transpila su constelacion ESM en Jest"
```

---

## Task 2: Sanitizador del AST (corazón de seguridad)

**Files:**
- Create: `src/components/gui/tabs/chat-mdx/mdx-sanitize.ts`
- Test: `src/components/gui/tabs/chat-mdx/mdx-sanitize.test.ts`

**Interfaces:**
- Consumes: nada (tipos mdast mínimos definidos localmente; sin imports ESM).
- Produces: `sanitizeMdxPlugin(allowed: Set<string>): () => (tree: MdastNode) => void` — plugin remark que limpia el árbol in-place.

- [ ] **Step 1: Escribir los tests (fallan: módulo inexistente)**

Create `src/components/gui/tabs/chat-mdx/mdx-sanitize.test.ts`:
```ts
import { sanitizeMdxPlugin } from "./mdx-sanitize";

// Corre el transformer sobre un mdast construido a mano (sin parsear MDX real,
// así el test es puro y no arrastra dependencias ESM).
function run(tree: any, allowed: string[] = []) {
  const transformer = sanitizeMdxPlugin(new Set(allowed))();
  transformer(tree);
  return tree;
}
function types(tree: any): string[] {
  const acc: string[] = [];
  const walk = (n: any) => {
    acc.push(n.type);
    (n.children ?? []).forEach(walk);
  };
  (tree.children ?? []).forEach(walk);
  return acc;
}

test("borra imports/exports (mdxjsEsm) y conserva la prosa", () => {
  const tree = {
    type: "root",
    children: [
      { type: "mdxjsEsm", value: "import x from 'y'" },
      { type: "paragraph", children: [{ type: "text", value: "hola" }] },
    ],
  };
  run(tree);
  expect(types(tree)).not.toContain("mdxjsEsm");
  expect(types(tree)).toContain("text");
});

test("borra expresiones {} de bloque e inline", () => {
  const tree = {
    type: "root",
    children: [
      { type: "mdxFlowExpression", value: "fetch('/x')" },
      {
        type: "paragraph",
        children: [
          { type: "text", value: "a" },
          { type: "mdxTextExpression", value: "alert(1)" },
          { type: "text", value: "b" },
        ],
      },
    ],
  };
  run(tree);
  const t = types(tree);
  expect(t).not.toContain("mdxFlowExpression");
  expect(t).not.toContain("mdxTextExpression");
});

test("degrada (unwrap) tags fuera de la whitelist pero conserva su contenido", () => {
  const tree = {
    type: "root",
    children: [
      {
        type: "mdxJsxFlowElement",
        name: "Foo",
        attributes: [],
        children: [{ type: "text", value: "adentro" }],
      },
    ],
  };
  run(tree, []); // whitelist vacía (Fase 0)
  const t = types(tree);
  expect(t).not.toContain("mdxJsxFlowElement");
  expect(t).toContain("text");
});

test("conserva tags whitelisted pero descarta attrs no-literales", () => {
  const tree = {
    type: "root",
    children: [
      {
        type: "mdxJsxFlowElement",
        name: "Callout",
        attributes: [
          { type: "mdxJsxAttribute", name: "type", value: "warn" },
          {
            type: "mdxJsxAttribute",
            name: "bad",
            value: { type: "mdxJsxAttributeValueExpression", value: "fetch('/x')" },
          },
          { type: "mdxJsxExpressionAttribute", value: "...spread" },
        ],
        children: [],
      },
    ],
  };
  const out = run(tree, ["Callout"]);
  const el = out.children[0];
  expect(el.type).toBe("mdxJsxFlowElement");
  expect(el.attributes).toHaveLength(1);
  expect(el.attributes[0].name).toBe("type");
});
```

- [ ] **Step 2: Correr los tests y verlos fallar**

Run: `npm test -- mdx-sanitize`
Expected: FAIL con "Cannot find module './mdx-sanitize'".

- [ ] **Step 3: Implementar el sanitizador**

Create `src/components/gui/tabs/chat-mdx/mdx-sanitize.ts`:
```ts
// Sanitizador del AST (mdast) de MDX. Convierte MDX en markup declarativo
// seguro: elimina TODO JS ejecutable del modelo y degrada los tags que no estén
// en la whitelist. Definimos los tipos mdast mínimos a mano para no importar
// dependencias ESM y poder testear este módulo de forma pura.

interface MdxAttr {
  type: string; // "mdxJsxAttribute" | "mdxJsxExpressionAttribute"
  name?: string;
  value?: string | { type: string; value?: string } | null;
}
interface MdastNode {
  type: string;
  name?: string | null;
  value?: string;
  children?: MdastNode[];
  attributes?: MdxAttr[];
  [key: string]: unknown;
}

// Nodos que representan JS arbitrario del modelo → se eliminan siempre.
const JS_NODE_TYPES = new Set([
  "mdxjsEsm", // import / export
  "mdxFlowExpression", // {expr} a nivel bloque
  "mdxTextExpression", // {expr} inline
]);

const JSX_ELEMENT_TYPES = new Set(["mdxJsxFlowElement", "mdxJsxTextElement"]);

// Solo sobreviven attrs que sean literales string: <C a="x" />. Se descartan
// <C a={expr} /> (value es un objeto de expresión) y {...spread}
// (mdxJsxExpressionAttribute).
function sanitizeAttributes(attrs: MdxAttr[]): MdxAttr[] {
  return attrs.filter(
    (a) =>
      a.type === "mdxJsxAttribute" &&
      (typeof a.value === "string" || a.value == null)
  );
}

// Reescribe un array de hijos: borra JS, degrada tags no permitidos a su
// contenido (unwrap), y recursa. Devuelve un array nuevo.
function sanitizeChildren(
  children: MdastNode[],
  allowed: Set<string>
): MdastNode[] {
  const out: MdastNode[] = [];
  for (const node of children) {
    if (JS_NODE_TYPES.has(node.type)) continue;

    if (JSX_ELEMENT_TYPES.has(node.type)) {
      const inner = node.children
        ? sanitizeChildren(node.children, allowed)
        : [];
      const name = node.name ?? "";
      if (!name || !allowed.has(name)) {
        out.push(...inner); // unwrap: preservamos el contenido, no el tag
        continue;
      }
      out.push({
        ...node,
        children: inner,
        attributes: sanitizeAttributes(node.attributes ?? []),
      });
      continue;
    }

    if (node.children) {
      out.push({ ...node, children: sanitizeChildren(node.children, allowed) });
    } else {
      out.push(node);
    }
  }
  return out;
}

// Plugin remark: recibe la whitelist de componentes permitidos y devuelve el
// transformer. Con whitelist vacía (Fase 0), el resultado es markdown puro sin
// JS ni componentes.
export function sanitizeMdxPlugin(allowed: Set<string>) {
  return function () {
    return function (tree: MdastNode) {
      tree.children = sanitizeChildren(tree.children ?? [], allowed);
    };
  };
}
```

- [ ] **Step 4: Correr los tests y verlos pasar**

Run: `npm test -- mdx-sanitize`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/gui/tabs/chat-mdx/mdx-sanitize.ts src/components/gui/tabs/chat-mdx/mdx-sanitize.test.ts
git commit -m "feat(ai): sanitizador del AST de MDX (sin JS ejecutable del modelo)"
```

---

## Task 3: Mover el bloque SQL y armar el catálogo de markdown

**Files:**
- Create: `src/components/gui/tabs/chat-mdx/sql-code-block.tsx`
- Create: `src/components/gui/tabs/chat-mdx/mdx-catalog.tsx`

> **Nota de secuencia:** esta task NO toca `chat-tab.tsx`. Copia (no mueve) la
> lógica de `CodeBlock`/`SQL_LANGS` a `sql-code-block.tsx`. Habrá duplicación
> transitoria hasta la Task 5, que borra las copias viejas de `chat-tab.tsx` y
> hace todo el wiring. Así cada task deja el build en verde.

**Interfaces:**
- Consumes: nada nuevo. Reusa `SqlEditor`, `Button`, `scc`, `SupportedDialect` (ya importados por chat-tab).
- Produces:
  - `sql-code-block.tsx`: `SQL_LANGS: Set<string>`, `SqlCodeBlock({ code, dialect }: { code: string; dialect: SupportedDialect })`.
  - `mdx-catalog.tsx`: `CATALOG_NAMES: Set<string>` (vacío), `makeMdxComponents(dialect: SupportedDialect): Record<string, React.ComponentType<any>>`.

- [ ] **Step 1: Crear `sql-code-block.tsx` (copiar la lógica desde chat-tab, sin borrar el original)**

Create `src/components/gui/tabs/chat-mdx/sql-code-block.tsx` con el contenido de `CodeBlock` (chat-tab.tsx:81-118) y `SQL_LANGS` (chat-tab.tsx:122-133), renombrando `CodeBlock`→`SqlCodeBlock` y exportando ambos. No borres el original de `chat-tab.tsx` (eso lo hace la Task 5):
```tsx
"use client";
import SqlEditor from "@/components/gui/sql-editor";
import { Button } from "@/components/ui/button";
import { scc } from "@/core/command";
import { SupportedDialect } from "@/drivers/base-driver";
import { ArrowSquareOut, Copy } from "@phosphor-icons/react";
import { useCallback } from "react";
import { toast } from "sonner";

// Lenguajes que tratamos como SQL → SqlEditor con "Abrir en editor".
export const SQL_LANGS = new Set([
  "sql", "postgres", "postgresql", "psql", "plpgsql",
  "mysql", "mariadb", "sqlite", "tsql", "",
]);

export function SqlCodeBlock({
  code,
  dialect,
}: {
  code: string;
  dialect: SupportedDialect;
}) {
  const onCopy = useCallback(() => {
    window.navigator.clipboard
      .writeText(code)
      .then(() => toast.success("SQL copiado al portapapeles"))
      .catch(() => toast.error("No se pudo copiar"));
  }, [code]);

  const onOpenInEditor = useCallback(() => {
    scc.tabs.openBuiltinQuery({ name: "From Chat", initialCode: code });
  }, [code]);

  return (
    <div className="my-2 overflow-hidden rounded-panel border">
      <div className="max-h-[300px] overflow-auto bg-neutral-50 dark:bg-neutral-950">
        <SqlEditor value={code} dialect={dialect} readOnly />
      </div>
      <div className="flex gap-2 border-t bg-neutral-50 p-2 dark:bg-neutral-950">
        <Button variant="outline" size="sm" onClick={onOpenInEditor}>
          <ArrowSquareOut className="mr-1.5 h-4 w-4" />
          Abrir en editor
        </Button>
        <Button variant="outline" size="sm" onClick={onCopy}>
          <Copy className="mr-1.5 h-4 w-4" />
          Copiar
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Crear el catálogo de markdown**

Create `src/components/gui/tabs/chat-mdx/mdx-catalog.tsx`:
```tsx
"use client";
import { SupportedDialect } from "@/drivers/base-driver";
import { SqlCodeBlock, SQL_LANGS } from "./sql-code-block";

// Whitelist de componentes que el MODELO puede emitir. En Fase 0 está vacía:
// solo markdown estándar. Las fases 1-4 la irán poblando (Callout, Kpi,
// SqlBlock, QueryResult, Chart).
export const CATALOG_NAMES = new Set<string>();

// Override del code fence: SQL → SqlCodeBlock; el resto (y el inline) → <code>.
// MDX renderiza fenced code como <pre><code class="language-xxx">. Con `pre`
// passthrough, el estilo de bloque lo maneja este componente.
function CodeOverride({
  className,
  children,
  dialect,
}: {
  className?: string;
  children?: React.ReactNode;
  dialect: SupportedDialect;
}) {
  const lang = /language-(\w+)/.exec(className ?? "")?.[1]?.toLowerCase() ?? "";
  const isBlock = Boolean(className);
  const code = String(children ?? "").replace(/\n$/, "");

  if (isBlock && SQL_LANGS.has(lang)) {
    return <SqlCodeBlock code={code} dialect={dialect} />;
  }
  if (isBlock) {
    return (
      <pre className="my-2 overflow-auto rounded-panel border bg-neutral-50 p-2 text-xs dark:bg-neutral-950">
        <code>{children}</code>
      </pre>
    );
  }
  return (
    <code className="rounded bg-neutral-100 px-1 py-0.5 text-xs dark:bg-neutral-800">
      {children}
    </code>
  );
}

// Componentes que se pasan a <Content components={...} />. Incluye los overrides
// de markdown (con dialect cerrado por closure) y, más adelante, los del
// catálogo del modelo.
export function makeMdxComponents(
  dialect: SupportedDialect
): Record<string, React.ComponentType<any>> {
  return {
    pre: (props: { children?: React.ReactNode }) => <>{props.children}</>,
    code: (props: { className?: string; children?: React.ReactNode }) => (
      <CodeOverride {...props} dialect={dialect} />
    ),
    a: (props: { href?: string; children?: React.ReactNode }) => (
      <a
        {...props}
        target="_blank"
        rel="noreferrer"
        className="underline underline-offset-2"
      />
    ),
  };
}
```

- [ ] **Step 3: (sin cambios en `chat-tab.tsx`)**

`chat-tab.tsx` NO se toca en esta task. La duplicación transitoria de
`CodeBlock`/`SQL_LANGS` (una copia vieja en `chat-tab.tsx`, la nueva en
`sql-code-block.tsx`) es intencional y la resuelve la Task 5.

- [ ] **Step 4: Typecheck del catálogo**

Run: `npx tsc --noEmit --skipLibCheck 2>&1 | grep -E "chat-mdx" | head`
Expected: sin errores dentro de `chat-mdx/`. El build global sigue verde
(no se rompió nada en `chat-tab.tsx`).

- [ ] **Step 5: Commit**

```bash
git add src/components/gui/tabs/chat-mdx/sql-code-block.tsx src/components/gui/tabs/chat-mdx/mdx-catalog.tsx
git commit -m "feat(ai): catalogo markdown MDX + bloque SQL en chat-mdx"
```

---

## Task 4: Renderer MDX (compila al cerrar, con fallback)

**Files:**
- Create: `src/components/gui/tabs/chat-mdx/mdx-renderer.tsx`
- Test: `src/components/gui/tabs/chat-mdx/mdx-renderer.test.tsx`

**Interfaces:**
- Consumes: `sanitizeMdxPlugin` (Task 2), `makeMdxComponents` + `CATALOG_NAMES` (Task 3), `evaluate` de `@mdx-js/mdx`, `react/jsx-runtime`.
- Produces: `MdxRenderer({ content, streaming, dialect }: { content: string; streaming?: boolean; dialect: SupportedDialect })`.

- [ ] **Step 1: Escribir los tests de integración (fallan: módulo inexistente)**

Create `src/components/gui/tabs/chat-mdx/mdx-renderer.test.tsx`:
```tsx
/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from "@testing-library/react";
import { MdxRenderer } from "./mdx-renderer";

const dialect = "sqlite" as any;

test("renderiza markdown estándar (negrita)", async () => {
  render(<MdxRenderer content="texto **fuerte**" dialect={dialect} />);
  await waitFor(() =>
    expect(screen.getByText("fuerte").tagName).toBe("STRONG")
  );
});

test("no ejecuta JS del modelo: {globalThis.__pwned = true} se descarta", async () => {
  (globalThis as any).__pwned = undefined;
  render(
    <MdxRenderer content={"antes {globalThis.__pwned = true} despues"} dialect={dialect} />
  );
  await waitFor(() => expect(screen.getByText(/despues/)).toBeInTheDocument());
  expect((globalThis as any).__pwned).toBeUndefined();
});

test("degrada un tag no whitelisted a su contenido, sin romper", async () => {
  render(<MdxRenderer content={"<Foo>contenido</Foo>"} dialect={dialect} />);
  await waitFor(() =>
    expect(screen.getByText(/contenido/)).toBeInTheDocument()
  );
});

test("mientras streaming muestra texto plano (no compila componentes)", () => {
  render(
    <MdxRenderer content={"# titulo"} streaming dialect={dialect} />
  );
  // En texto plano el "# titulo" se muestra crudo (no como <h1>).
  expect(screen.getByText("# titulo")).toBeInTheDocument();
});
```

- [ ] **Step 2: Correr los tests y verlos fallar**

Run: `npm test -- mdx-renderer`
Expected: FAIL con "Cannot find module './mdx-renderer'".

- [ ] **Step 3: Implementar el renderer**

Create `src/components/gui/tabs/chat-mdx/mdx-renderer.tsx`:
```tsx
"use client";
import { evaluate } from "@mdx-js/mdx";
import { SupportedDialect } from "@/drivers/base-driver";
import { Component, ReactNode, useEffect, useMemo, useState } from "react";
import * as runtime from "react/jsx-runtime";
import { CATALOG_NAMES, makeMdxComponents } from "./mdx-catalog";
import { sanitizeMdxPlugin } from "./mdx-sanitize";

// Fallback: el render de texto plano de siempre. Se usa mientras el mensaje
// streamea y si la compilación MDX falla → cero regresión respecto a la UX
// previa.
function PlainText({ content }: { content: string }) {
  return <div className="text-sm whitespace-pre-wrap">{content}</div>;
}

// Atrapa errores de render de un componente MDX y cae al fallback de texto.
class MdxErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

type MDXContent = (props: { components?: unknown }) => JSX.Element;

export function MdxRenderer({
  content,
  streaming,
  dialect,
}: {
  content: string;
  streaming?: boolean;
  dialect: SupportedDialect;
}) {
  const [Content, setContent] = useState<MDXContent | null>(null);
  const [failed, setFailed] = useState(false);
  const remarkPlugins = useMemo(
    () => [sanitizeMdxPlugin(CATALOG_NAMES)],
    []
  );
  const components = useMemo(() => makeMdxComponents(dialect), [dialect]);

  useEffect(() => {
    // No compilamos mientras streamea: el markdown parcial rompe el parser.
    if (streaming) {
      setContent(null);
      setFailed(false);
      return;
    }
    let cancelled = false;
    evaluate(content, { ...runtime, remarkPlugins })
      .then((mod) => {
        if (!cancelled) {
          setContent(() => mod.default as unknown as MDXContent);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [content, streaming, remarkPlugins]);

  if (streaming || failed || !Content) {
    return <PlainText content={content} />;
  }

  return (
    <MdxErrorBoundary fallback={<PlainText content={content} />}>
      <div className="prose-chat text-sm">
        <Content components={components} />
      </div>
    </MdxErrorBoundary>
  );
}
```

- [ ] **Step 4: Correr los tests y verlos pasar**

Run: `npm test -- mdx-renderer`
Expected: PASS (4 tests). Si el test de "no ejecuta JS" fallara porque la expresión llegó a evaluarse, revisar que `sanitizeMdxPlugin` esté efectivamente en `remarkPlugins` y que borre `mdxFlowExpression`/`mdxTextExpression`.

- [ ] **Step 5: Commit**

```bash
git add src/components/gui/tabs/chat-mdx/mdx-renderer.tsx src/components/gui/tabs/chat-mdx/mdx-renderer.test.tsx
git commit -m "feat(ai): renderer MDX con compilacion al cerrar y fallback a texto"
```

---

## Task 5: Enchufar `MdxRenderer` en `AssistantMessage`

**Files:**
- Modify: `src/components/gui/tabs/chat-tab.tsx` (`AssistantMessage`, retirar `parseMessageSegments` + `MessageSegment`)

**Interfaces:**
- Consumes: `MdxRenderer` (Task 4).
- Produces: `AssistantMessage` renderiza vía MDX; misma firma pública `AssistantMessage({ content, dialect })` más el paso opcional de `streaming`.

- [ ] **Step 1: Reemplazar el cuerpo de `AssistantMessage`**

En `src/components/gui/tabs/chat-tab.tsx`, reemplazar la función `AssistantMessage` (líneas 135-181) por:
```tsx
function AssistantMessage({
  content,
  dialect,
  streaming,
}: {
  content: string;
  dialect: SupportedDialect;
  streaming?: boolean;
}) {
  return (
    <div className="flex flex-col">
      <MdxRenderer content={content} dialect={dialect} streaming={streaming} />
    </div>
  );
}
```

- [ ] **Step 2: Quitar el parser muerto y agregar el import**

En `chat-tab.tsx`, borrar todo lo que quedó muerto (ya reencarnado en `chat-mdx/`):
- `type MessageSegment` y `function parseMessageSegments`.
- La función `CodeBlock` y la constante `SQL_LANGS` (las copias viejas; la versión viva es `SqlCodeBlock` en `sql-code-block.tsx`).

Agregar el import cerca de los otros imports locales:
```tsx
import { MdxRenderer } from "./chat-mdx/mdx-renderer";
```
Quitar imports que quedaron sin uso tras los borrados (`SqlEditor`, `scc`, `Copy`, `ArrowSquareOut`, `toast`, `useCallback`, y cualquier ícono que solo usaba `CodeBlock`, si ya no se usan en el archivo). Verificar con el lint del Step 4.

- [ ] **Step 3: Pasar `streaming` en el call site de `AssistantMessage`**

Buscar el uso de `<AssistantMessage` en el render de mensajes y pasarle `streaming={message.streaming}` (el `ChatMessage` ya tiene la flag). Ejemplo:
```tsx
<AssistantMessage
  content={/* texto acumulado del assistant */}
  dialect={dialect}
  streaming={message.streaming}
/>
```

- [ ] **Step 4: Typecheck + lint + tests completos**

Run:
```bash
npx tsc --noEmit --skipLibCheck && npm run lint && npm test
```
Expected: sin errores de TS, sin errores de lint (imports sin uso resueltos), y toda la suite en verde.

- [ ] **Step 5: Verificación manual (opcional, recomendada)**

Run: `npm run dev` → abrir el AI tab → mandar un mensaje que devuelva markdown (listas, **negrita**, un bloque ```sql). Confirmar: markdown formateado, el bloque SQL sigue mostrando el `SqlEditor` con "Abrir en editor", y que mientras streamea se ve texto plano y al cerrar hace el upgrade.

- [ ] **Step 6: Commit**

```bash
git add src/components/gui/tabs/chat-tab.tsx
git commit -m "feat(ai): AssistantMessage renderiza los mensajes con MDX"
```

---

## Self-Review (hecho por el autor del plan)

**Spec coverage (Fase 0 del spec):**
- Render markdown estándar → Task 4/5 (MDX es superset de markdown). ✓
- No ejecutar JS del modelo → Task 2 (sanitizador) + test en Task 4. ✓
- Streaming: markdown mientras llega, MDX al cerrar → Task 4 (`if (streaming) return`). ✓
- Fallback a texto plano (cero regresión) → Task 4 (`PlainText` + `MdxErrorBoundary`). ✓
- No perder el bloque SQL actual → Task 3 (`SqlCodeBlock` + override `code`). ✓
- Componentes del modelo (Chart/QueryResult/SqlBlock/Callout/Kpi) → **fuera de Fase 0** (fases 1-4, plan aparte). Documentado.

**Placeholder scan:** sin TBD/TODO; todo el código está completo en cada step. La única nota abierta (troubleshooting de `transformIgnorePatterns`) es guía de operación, no un placeholder de implementación.

**Type consistency:** `sanitizeMdxPlugin(Set<string>)`, `makeMdxComponents(dialect)`, `CATALOG_NAMES`, `SqlCodeBlock({code,dialect})`, `SQL_LANGS`, `MdxRenderer({content,streaming,dialect})` — usados con la misma firma en las tareas que los consumen. ✓

**Riesgo principal:** la lista de `transformIgnorePatterns` puede necesitar ajuste si aparece un paquete ESM transitivo no cubierto (Task 1, Step 5 lo contempla).
