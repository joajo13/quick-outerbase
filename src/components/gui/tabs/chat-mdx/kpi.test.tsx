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
