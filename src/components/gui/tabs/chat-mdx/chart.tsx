"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type ChartType = "bar" | "line" | "pie";
const TYPES = new Set<ChartType>(["bar", "line", "pie"]);

// Paleta fija (evita depender de theme runtime). Suficiente para charts de chat.
const COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#a855f7", "#14b8a6"];

// Cantidad máxima de puntos que le pasamos a recharts. Sin este límite, un
// array gigante (dentro de la ventana de salida del modelo) montaría miles de
// nodos SVG y congelaría la tab.
const MAX_CHART_POINTS = 200;

function parseData(raw: string | undefined): Record<string, unknown>[] | null {
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function Chart({
  type,
  data,
  x,
  y,
}: {
  type?: string;
  data?: string;
  x?: string;
  y?: string;
}) {
  const parsed = parseData(data);
  if (!parsed || parsed.length === 0) {
    return (
      <div className="my-2 rounded-panel border border-red-300 bg-red-50 p-2 text-xs text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
        No se pudo mostrar el gráfico (data inválida).
      </div>
    );
  }

  const kind = (TYPES.has(type as ChartType) ? type : "bar") as ChartType;
  const xKey = x ?? "name";
  const yKey = y ?? "value";
  const points = parsed.slice(0, MAX_CHART_POINTS);

  return (
    <div className="my-2 h-64 w-full rounded-panel border p-2">
      <ResponsiveContainer width="100%" height="100%">
        {kind === "line" ? (
          <LineChart data={points}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey={xKey} fontSize={11} />
            <YAxis fontSize={11} />
            <Tooltip />
            <Line type="monotone" dataKey={yKey} stroke={COLORS[0]} dot={false} />
          </LineChart>
        ) : kind === "pie" ? (
          <PieChart>
            <Tooltip />
            <Pie data={points} dataKey={yKey} nameKey={xKey} outerRadius="80%" label>
              {points.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
          </PieChart>
        ) : (
          <BarChart data={points}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey={xKey} fontSize={11} />
            <YAxis fontSize={11} />
            <Tooltip />
            <Bar dataKey={yKey} fill={COLORS[0]} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
