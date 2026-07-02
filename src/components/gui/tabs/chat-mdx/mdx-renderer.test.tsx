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

test("renderiza una tabla markdown (GFM) como <table>, no texto plano", async () => {
  const md = "| id | nombre |\n|----|--------|\n| 1 | Ana |\n| 2 | Beto |";
  render(<MdxRenderer content={md} dialect={dialect} />);
  // Sin remark-gfm, "nombre" quedaría dentro de un <p> con los pipes crudos
  // ("| id | nombre |") y este getByText fallaría. Con gfm es una celda real.
  await waitFor(() => expect(screen.getByText("nombre")).toBeInTheDocument());
  expect(screen.getByText("nombre").closest("table")).toBeTruthy();
  expect(screen.getByText("Ana")).toBeInTheDocument();
  expect(screen.getByText("Beto")).toBeInTheDocument();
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

// Regresión de seguridad (Fix 1): React 19 bloquea `javascript:` en href, pero
// no `data:` (que puede abrir un documento con <script> en su propio origen).
// El override de `a` en mdx-catalog.tsx sólo permite esquemas seguros; para
// cualquier otro, el href se descarta y el link queda sin navegar.
test("no deja navegable un link con href data: (bloquea data:text/html con script)", async () => {
  render(
    <MdxRenderer
      content={"[click](data:text/html,<script>alert(1)</script>)"}
      dialect={dialect}
    />
  );
  await waitFor(() => expect(screen.getByText("click")).toBeInTheDocument());
  const link = screen.getByText("click").closest("a");
  expect(link).not.toBeNull();
  const href = link?.getAttribute("href");
  expect(!href || !href.startsWith("data:")).toBe(true);
});

test("no deja navegable un link con href javascript: (bloqueado también a nivel mdx-catalog)", async () => {
  render(
    <MdxRenderer
      content={"[click](javascript:alert(1))"}
      dialect={dialect}
    />
  );
  await waitFor(() => expect(screen.getByText("click")).toBeInTheDocument());
  const link = screen.getByText("click").closest("a");
  expect(link).not.toBeNull();
  const href = link?.getAttribute("href");
  expect(!href || !href.startsWith("javascript:")).toBe(true);
});

test("renderiza un componente whitelisted (Callout) al cerrar el stream", async () => {
  render(
    <MdxRenderer content={'<Callout type="tip">probando</Callout>'} dialect={dialect} />
  );
  await waitFor(() => expect(screen.getByText("probando")).toBeInTheDocument());
});

test("renderiza <SqlBlock sql=...> con el SQL provisto", async () => {
  render(
    <MdxRenderer content={'<SqlBlock sql="SELECT 1" />'} dialect={dialect} />
  );
  // SqlCodeBlock monta el editor read-only + botón "Abrir en editor".
  await waitFor(() =>
    expect(screen.getByText("Abrir en editor")).toBeInTheDocument()
  );
});

test("renderiza <QueryResult> como tabla al cerrar el stream", async () => {
  render(
    <MdxRenderer content={'<QueryResult headers=\'["id"]\' rows=\'[[7]]\' />'} dialect={dialect} />
  );
  await waitFor(() => expect(screen.getByText("id")).toBeInTheDocument());
  expect(screen.getByText("7")).toBeInTheDocument();
});
