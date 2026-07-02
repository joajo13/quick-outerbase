"use client";
import { SupportedDialect } from "@/drivers/base-driver";
import { SqlCodeBlock, SQL_LANGS } from "./sql-code-block";
import { Callout } from "./callout";
import { Kpi } from "./kpi";
import { QueryResult } from "./query-result";
import { Chart } from "./chart";

// Whitelist de componentes que el MODELO puede emitir. Implementados: Callout,
// Kpi, SqlBlock, QueryResult y Chart.
export const CATALOG_NAMES = new Set<string>([
  "Callout",
  "Kpi",
  "SqlBlock",
  "QueryResult",
  "Chart",
]);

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
    a: (props: { href?: string; children?: React.ReactNode }) => {
      // React 19 bloquea `javascript:` en href, pero no `data:` ni `vbscript:`
      // (ni otros esquemas raros). Como esto renderiza contenido generado por
      // el modelo, sólo permitimos esquemas seguros conocidos; si no matchea,
      // se descarta el href y el link queda sin navegar (pero visible).
      const safe = /^(https?:|mailto:|\/|#)/i.test(props.href ?? "");
      return (
        <a
          {...props}
          href={safe ? props.href : undefined}
          target="_blank"
          rel="noreferrer noopener"
          className="underline underline-offset-2"
        />
      );
    },
    // Estilos para las tablas markdown (GFM). Aplican a los nodos `table`/`th`/
    // `td` que genera remark-gfm desde la sintaxis de pipes. Un `<table>` escrito
    // como JSX por el modelo NO llega acá: `table` no está en CATALOG_NAMES, así
    // que el sanitizador lo degrada. Por eso las props vienen de gfm (p. ej. el
    // align de columna vía `style`), no de atributos arbitrarios del modelo.
    table: (props: { children?: React.ReactNode }) => (
      <div className="my-2 overflow-x-auto rounded-panel border">
        <table {...props} className="w-full border-collapse text-xs" />
      </div>
    ),
    thead: (props: { children?: React.ReactNode }) => (
      <thead {...props} className="bg-neutral-50 dark:bg-neutral-950" />
    ),
    th: (props: { children?: React.ReactNode }) => (
      <th {...props} className="border-b px-2 py-1 text-left font-medium" />
    ),
    td: (props: { children?: React.ReactNode }) => (
      <td {...props} className="border-b px-2 py-1 align-top" />
    ),
    // SEGURIDAD: el sistema es seguro porque cada componente del catálogo
    // desestructura props nombrados y NUNCA hace spread ({...props}) sobre un
    // elemento del DOM. El sanitizador filtra atributos por TIPO (solo strings
    // literales), no por nombre — un `onClick="..."` string podría sobrevivir
    // el AST, pero es inocuo mientras ningún componente lo reenvíe al DOM.
    // NUNCA agregues acá un componente que haga {...props} sobre un elemento
    // DOM sin sanitizar.
    Callout: (props: { type?: string; title?: string; children?: React.ReactNode }) => (
      <Callout {...props} />
    ),
    Kpi: (props: { label?: string; value?: string; hint?: string }) => (
      <Kpi {...props} />
    ),
    SqlBlock: (props: { sql?: string; children?: React.ReactNode }) => (
      <SqlCodeBlock
        code={String(props.sql ?? props.children ?? "").trim()}
        dialect={dialect}
      />
    ),
    QueryResult: (props: { headers?: string; rows?: string; rowCount?: string }) => (
      <QueryResult {...props} />
    ),
    Chart: (props: { type?: string; data?: string; x?: string; y?: string }) => (
      <Chart {...props} />
    ),
  };
}
