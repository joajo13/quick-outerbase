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
