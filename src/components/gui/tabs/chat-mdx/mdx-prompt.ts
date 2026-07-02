// Vocabulario de componentes MDX que el modelo puede emitir en el chat.
// Se inyecta en el system prompt (getSystemContent). Importante: los atributos
// van como STRINGS literales (el sanitizador elimina expresiones {…}); los que
// llevan datos estructurados (headers/rows/data) los reciben como JSON dentro
// del string. Describir SOLO los componentes que existen en el catálogo.
export const MDX_COMPONENTS_PROMPT = [
  "Además de markdown, podés usar estos componentes (escribilos como JSX, con atributos entre comillas):",
  '- <Callout type="info|warn|tip|error" title="opcional">texto markdown</Callout> — para destacar una nota, advertencia o tip.',
  '- <Kpi label="etiqueta" value="valor" hint="opcional" /> — para resaltar una métrica.',
  '- <SqlBlock sql="SELECT ..." /> — para mostrar una query SQL propuesta (read-only, con botón para abrirla en el editor). Para SQL largo o multilínea, usá un bloque ```sql en su lugar.',
  '- <QueryResult headers=\'["col1","col2"]\' rows=\'[["a",1],["b",2]]\' rowCount="2" /> — para mostrar filas como tabla. headers y rows van como JSON válido dentro del atributo string.',
  '- <Chart type="bar|line|pie" data=\'[{"name":"Ene","value":10}]\' x="name" y="value" /> — para graficar datos. data va como JSON (array de objetos) dentro del atributo string; x/y son los nombres de las claves.',
  "No uses expresiones {…} en los atributos (solo strings). No inventes otros componentes.",
].join("\n");
