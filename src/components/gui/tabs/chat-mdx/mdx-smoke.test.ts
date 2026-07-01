import { evaluate } from "@mdx-js/mdx";
import * as runtime from "react/jsx-runtime";

// Smoke: @mdx-js/mdx (ESM puro) debe poder importarse y compilar bajo Jest.
// Si transformIgnorePatterns no incluye la constelación MDX, este test falla
// con "Cannot use import statement outside a module".
test("evaluate compila un MDX mínimo", async () => {
  const mod = await evaluate("# hola", { ...runtime });
  expect(typeof mod.default).toBe("function");
});
