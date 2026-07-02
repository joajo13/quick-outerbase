"use client";
import {
  Info,
  WarningCircle,
  Lightbulb,
  XCircle,
} from "@phosphor-icons/react";
import { ReactNode } from "react";

type CalloutType = "info" | "warn" | "tip" | "error";

// Estilo + ícono por tipo. Un type desconocido cae a "info".
const VARIANTS: Record<
  CalloutType,
  { icon: typeof Info; className: string }
> = {
  info: {
    icon: Info,
    className:
      "border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-100",
  },
  warn: {
    icon: WarningCircle,
    className:
      "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100",
  },
  tip: {
    icon: Lightbulb,
    className:
      "border-green-300 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950 dark:text-green-100",
  },
  error: {
    icon: XCircle,
    className:
      "border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100",
  },
};

export function Callout({
  type,
  title,
  children,
}: {
  type?: string;
  title?: string;
  children?: ReactNode;
}) {
  const key = (type ?? "info") as CalloutType;
  const variant = VARIANTS[key] ?? VARIANTS.info;
  const Icon = variant.icon;
  return (
    <div
      className={`my-2 flex gap-2 rounded-panel border p-3 text-sm ${variant.className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" weight="fill" />
      <div className="min-w-0">
        {title ? <div className="mb-0.5 font-medium">{title}</div> : null}
        <div className="min-w-0 [&_p]:my-0">{children}</div>
      </div>
    </div>
  );
}
