"use client";

// Cantidad máxima de filas que mostramos en la mini-grilla read-only.
export const MAX_GRID_ROWS = 100;

// Formatea una celda para mostrarla como texto (null, blobs, objetos, strings largas).
export function formatCell(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (value instanceof Uint8Array || value instanceof ArrayBuffer) return "[blob]";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  const s = String(value);
  return s.length > 200 ? s.slice(0, 200) + "…" : s;
}

// Tabla read-only liviana (no virtualizada) para resultados chicos embebidos.
export function ResultGridTable({
  headers,
  rows,
  rowCount,
  durationMs,
}: {
  headers: string[];
  rows: unknown[][];
  rowCount?: number;
  durationMs?: number | null;
}) {
  const shown = rows.slice(0, MAX_GRID_ROWS);
  const total = rowCount ?? rows.length;
  return (
    <div className="my-2 overflow-hidden rounded-panel border">
      <div className="max-h-[300px] overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 bg-neutral-50 dark:bg-neutral-950">
            <tr>
              {headers.map((h, i) => (
                <th key={i} className="border-b px-2 py-1 text-left font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, ri) => (
              <tr key={ri} className="odd:bg-neutral-50/50 dark:odd:bg-neutral-900/50">
                {row.map((cell, ci) => (
                  <td key={ci} className="border-b px-2 py-1 align-top">
                    {formatCell(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="border-t bg-neutral-50 px-2 py-1 text-xs opacity-70 dark:bg-neutral-950">
        {total} fila{total === 1 ? "" : "s"}
        {rows.length > MAX_GRID_ROWS ? ` (mostrando ${MAX_GRID_ROWS})` : ""}
        {durationMs != null ? ` · ${durationMs} ms` : ""}
      </div>
    </div>
  );
}
