import type { Config } from "jest";
import nextJest from "next/jest.js";

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: "./",
});

// Add any custom config to be passed to Jest
const config: Config = {
  coveragePathIgnorePatterns: ["<rootDir>/.*.tsx$"],
  globals: {
    window: {},
  },
  testEnvironment: "node",
  // _deprecated/ = maquinaria cloud upstream fuera del build del CLI npx.
  testPathIgnorePatterns: ["<rootDir>/node_modules/", "<rootDir>/_deprecated/"],
  // Add more setup options before each test is run
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
};

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
const overrideJestConfig = async (): Promise<Config> => {
  const c: Config = await createJestConfig(config)();
  // estree-walker@3 solo expone "import" en su exports map (sin condición
  // "require"), asi que el resolver de Jest no lo encuentra aunque este en
  // transformIgnorePatterns. Lo apuntamos directo al archivo fuente.
  c.moduleNameMapper = {
    ...c.moduleNameMapper,
    "^estree-walker$": "<rootDir>/node_modules/estree-walker/src/index.js",
  };
  // La constelación de @mdx-js/mdx (unified/micromark/mdast/hast/estree) es ESM
  // puro; hay que transpilarla con SWC en Jest. Usamos prefijos con wildcard
  // para cubrir la familia sin enumerar cada paquete transitivo.
  // lucide-react entra por la misma razón: el catálogo MDX (Task 3) arrastra
  // componentes de la app (SqlCodeBlock → scc → mass-drop-table → Toolbar)
  // que importan iconos de lucide-react, cuyo build por defecto es ESM puro.
  c.transformIgnorePatterns = [
    "/node_modules/(?!(" +
      [
        "lucia", "oslo", "arctic", "@lucia-auth", "@t3-oss",
        "@mdx-js/.*", "unified", "unist-util-.*", "mdast-util-.*", "mdast",
        "micromark.*", "remark-.*", "rehype-.*", "hast-util-.*", "hastscript",
        "vfile.*", "estree-util-.*", "property-information",
        "space-separated-tokens", "comma-separated-tokens",
        "decode-named-character-reference", "character-entities.*",
        "bail", "trough", "is-plain-obj", "zwitch", "devlop", "ccount",
        "escape-string-regexp", "markdown-table", "longest-streak",
        "stringify-entities", "html-void-elements", "html-url-attributes",
        "markdown-extensions", "recma-.*", "esast-util-.*", "estree-walker",
        "is-alphabetical", "is-alphanumerical", "is-decimal", "is-hexadecimal",
        "parse-entities", "character-reference-invalid",
        "collapse-white-space", "trim-lines", "@ungap/structured-clone",
        "lucide-react",
      ].join("|") +
      "))",
  ];
  return c;
};

export default overrideJestConfig;
