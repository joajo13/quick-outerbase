// Sanitizador del AST (mdast) de MDX. Convierte MDX en markup declarativo
// seguro: elimina TODO JS ejecutable del modelo y degrada los tags que no estén
// en la whitelist. Definimos los tipos mdast mínimos a mano para no importar
// dependencias ESM y poder testear este módulo de forma pura.

interface MdxAttr {
  type: string; // "mdxJsxAttribute" | "mdxJsxExpressionAttribute"
  name?: string;
  value?: string | { type: string; value?: string } | null;
}
interface MdastNode {
  type: string;
  name?: string | null;
  value?: string;
  children?: MdastNode[];
  attributes?: MdxAttr[];
  [key: string]: unknown;
}

// Nodos que representan JS arbitrario del modelo → se eliminan siempre.
const JS_NODE_TYPES = new Set([
  "mdxjsEsm", // import / export
  "mdxFlowExpression", // {expr} a nivel bloque
  "mdxTextExpression", // {expr} inline
]);

const JSX_ELEMENT_TYPES = new Set(["mdxJsxFlowElement", "mdxJsxTextElement"]);

// Solo sobreviven attrs que sean literales string: <C a="x" />. Se descartan
// <C a={expr} /> (value es un objeto de expresión) y {...spread}
// (mdxJsxExpressionAttribute).
function sanitizeAttributes(attrs: MdxAttr[]): MdxAttr[] {
  return attrs.filter(
    (a) =>
      a.type === "mdxJsxAttribute" &&
      (typeof a.value === "string" || a.value == null)
  );
}

// Reescribe un array de hijos: borra JS, degrada tags no permitidos a su
// contenido (unwrap), y recursa. Devuelve un array nuevo.
function sanitizeChildren(
  children: MdastNode[],
  allowed: Set<string>
): MdastNode[] {
  const out: MdastNode[] = [];
  for (const node of children) {
    if (JS_NODE_TYPES.has(node.type)) continue;

    if (JSX_ELEMENT_TYPES.has(node.type)) {
      const inner = node.children
        ? sanitizeChildren(node.children, allowed)
        : [];
      const name = node.name ?? "";
      if (!name || !allowed.has(name)) {
        out.push(...inner); // unwrap: preservamos el contenido, no el tag
        continue;
      }
      out.push({
        ...node,
        children: inner,
        attributes: sanitizeAttributes(node.attributes ?? []),
      });
      continue;
    }

    if (node.children) {
      out.push({ ...node, children: sanitizeChildren(node.children, allowed) });
    } else {
      out.push(node);
    }
  }
  return out;
}

// Plugin remark: recibe la whitelist de componentes permitidos y devuelve el
// transformer. Con whitelist vacía (Fase 0), el resultado es markdown puro sin
// JS ni componentes.
export function sanitizeMdxPlugin(allowed: Set<string>) {
  return function () {
    return function (tree: MdastNode) {
      tree.children = sanitizeChildren(tree.children ?? [], allowed);
    };
  };
}
