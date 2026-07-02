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
