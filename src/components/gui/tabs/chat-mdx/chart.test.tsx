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

test("con más de 200 puntos igual renderiza el chart (cap no rompe el render)", () => {
  const many = Array.from({ length: 500 }, (_, i) => ({ name: `p${i}`, value: i }));
  const { container } = render(
    <Chart type="bar" data={JSON.stringify(many)} x="name" y="value" />
  );
  expect(screen.queryByText(/no se pudo/i)).not.toBeInTheDocument();
  expect(container.querySelector(".recharts-responsive-container")).toBeTruthy();
});
