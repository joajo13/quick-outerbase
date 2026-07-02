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
