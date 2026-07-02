"use client";
import SqlEditor from "@/components/gui/sql-editor";
import { Button } from "@/components/ui/button";
import { scc } from "@/core/command";
import { SupportedDialect } from "@/drivers/base-driver";
import { ArrowSquareOut, Copy } from "@phosphor-icons/react";
import { useCallback } from "react";
import { toast } from "sonner";

// Lenguajes que tratamos como SQL → SqlEditor con "Abrir en editor".
export const SQL_LANGS = new Set([
  "sql", "postgres", "postgresql", "psql", "plpgsql",
  "mysql", "mariadb", "sqlite", "tsql", "",
]);

export function SqlCodeBlock({
  code,
  dialect,
}: {
  code: string;
  dialect: SupportedDialect;
}) {
  const onCopy = useCallback(() => {
    window.navigator.clipboard
      .writeText(code)
      .then(() => toast.success("SQL copiado al portapapeles"))
      .catch(() => toast.error("No se pudo copiar"));
  }, [code]);

  const onOpenInEditor = useCallback(() => {
    scc.tabs.openBuiltinQuery({ name: "From Chat", initialCode: code });
  }, [code]);

  return (
    <div className="my-2 overflow-hidden rounded-panel border">
      <div className="max-h-[300px] overflow-auto bg-neutral-50 dark:bg-neutral-950">
        <SqlEditor value={code} dialect={dialect} readOnly />
      </div>
      <div className="flex gap-2 border-t bg-neutral-50 p-2 dark:bg-neutral-950">
        <Button variant="outline" size="sm" onClick={onOpenInEditor}>
          <ArrowSquareOut className="mr-1.5 h-4 w-4" />
          Abrir en editor
        </Button>
        <Button variant="outline" size="sm" onClick={onCopy}>
          <Copy className="mr-1.5 h-4 w-4" />
          Copiar
        </Button>
      </div>
    </div>
  );
}
