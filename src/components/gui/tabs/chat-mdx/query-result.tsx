"use client";
import { ResultGridTable } from "./result-grid";

// Parsea de forma segura un atributo string que debería contener JSON.
function parseJson<T>(raw: string | undefined): T | null {
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function QueryResult({
  headers,
  rows,
  rowCount,
}: {
  headers?: string;
  rows?: string;
  rowCount?: string;
}) {
  const parsedHeaders = parseJson<unknown[]>(headers);
  const parsedRows = parseJson<unknown[][]>(rows);

  if (!Array.isArray(parsedHeaders) || !Array.isArray(parsedRows)) {
    return (
      <div className="my-2 rounded-panel border border-red-300 bg-red-50 p-2 text-xs text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
        No se pudo mostrar el resultado (headers/rows inválidos).
      </div>
    );
  }

  const count = rowCount != null ? Number(rowCount) : undefined;
  return (
    <ResultGridTable
      headers={parsedHeaders.map((h) => String(h))}
      rows={parsedRows}
      rowCount={Number.isFinite(count) ? count : undefined}
    />
  );
}
