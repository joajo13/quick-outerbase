"use client";
import { evaluate } from "@mdx-js/mdx";
import { SupportedDialect } from "@/drivers/base-driver";
import { Component, ReactNode, useEffect, useMemo, useState } from "react";
import * as runtime from "react/jsx-runtime";
import { CATALOG_NAMES, makeMdxComponents } from "./mdx-catalog";
import { sanitizeMdxPlugin } from "./mdx-sanitize";

// Fallback: el render de texto plano de siempre. Se usa mientras el mensaje
// streamea y si la compilación MDX falla → cero regresión respecto a la UX
// previa.
function PlainText({ content }: { content: string }) {
  return <div className="text-sm whitespace-pre-wrap">{content}</div>;
}

// Atrapa errores de render de un componente MDX y cae al fallback de texto.
class MdxErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

type MDXContent = (props: { components?: unknown }) => JSX.Element;

export function MdxRenderer({
  content,
  streaming,
  dialect,
}: {
  content: string;
  streaming?: boolean;
  dialect: SupportedDialect;
}) {
  const [Content, setContent] = useState<MDXContent | null>(null);
  const [failed, setFailed] = useState(false);
  const remarkPlugins = useMemo(
    () => [sanitizeMdxPlugin(CATALOG_NAMES)],
    []
  );
  const components = useMemo(() => makeMdxComponents(dialect), [dialect]);

  useEffect(() => {
    // No compilamos mientras streamea: el markdown parcial rompe el parser.
    if (streaming) {
      setContent(null);
      setFailed(false);
      return;
    }
    let cancelled = false;
    evaluate(content, { ...runtime, remarkPlugins })
      .then((mod) => {
        if (!cancelled) {
          setContent(() => mod.default as unknown as MDXContent);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [content, streaming, remarkPlugins]);

  if (streaming || failed || !Content) {
    return <PlainText content={content} />;
  }

  return (
    <MdxErrorBoundary fallback={<PlainText content={content} />}>
      <div className="prose-chat text-sm">
        <Content components={components} />
      </div>
    </MdxErrorBoundary>
  );
}
