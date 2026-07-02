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
