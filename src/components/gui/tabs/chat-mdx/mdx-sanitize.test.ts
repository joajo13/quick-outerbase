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

// Regresión de seguridad: un peligro anidado ADENTRO de un tag whitelisted no
// debe sobrevivir sólo porque el tag contenedor está permitido. El tag se
// conserva, pero su contenido se sigue sanitizando recursivamente.
test("conserva el tag whitelisted pero elimina JS anidado adentro suyo", () => {
  const tree = {
    type: "root",
    children: [
      {
        type: "mdxJsxFlowElement",
        name: "Callout",
        attributes: [],
        children: [
          { type: "text", value: "antes" },
          { type: "mdxTextExpression", value: "alert(1)" },
          { type: "text", value: "despues" },
        ],
      },
    ],
  };
  const out = run(tree, ["Callout"]);
  const el = out.children[0];
  expect(el.type).toBe("mdxJsxFlowElement"); // el tag sobrevive
  const childTypes = el.children.map((c: any) => c.type);
  expect(childTypes).not.toContain("mdxTextExpression"); // pero el JS adentro no
  expect(childTypes).toContain("text");
});

// El unwrap también aplica a JSX inline (mdxJsxTextElement), no sólo al de
// bloque: si no está en la whitelist, se descarta el tag y sobrevive el texto.
test("degrada (unwrap) JSX inline (mdxJsxTextElement) fuera de la whitelist", () => {
  const tree = {
    type: "root",
    children: [
      {
        type: "paragraph",
        children: [
          { type: "text", value: "antes " },
          {
            type: "mdxJsxTextElement",
            name: "Bar",
            attributes: [],
            children: [{ type: "text", value: "adentro" }],
          },
          { type: "text", value: " despues" },
        ],
      },
    ],
  };
  run(tree, []); // whitelist vacía (Fase 0)
  const t = types(tree);
  expect(t).not.toContain("mdxJsxTextElement");
  expect(t).toContain("text");
});

// Regresión de seguridad: un peligro enterrado dentro de una lista (varios
// niveles de anidamiento genérico: listItem -> paragraph -> expresión) debe
// ser eliminado igual, ejercitando la rama de recursión genérica (no JSX).
test("elimina expresiones {} enterradas dentro de una lista", () => {
  const tree = {
    type: "root",
    children: [
      {
        type: "list",
        children: [
          {
            type: "listItem",
            children: [
              {
                type: "paragraph",
                children: [
                  { type: "text", value: "item " },
                  { type: "mdxFlowExpression", value: "fetch('/x')" },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
  run(tree);
  const t = types(tree);
  expect(t).not.toContain("mdxFlowExpression");
  expect(t).toContain("listItem");
  expect(t).toContain("text");
});
