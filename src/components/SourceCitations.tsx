import React from "react";
import { ExternalLink, ShieldCheck } from "lucide-react";
import type { GroundedSource } from "../types/legal";

interface Props {
  sources: GroundedSource[];
  verifiedAt?: string;
}

export const SourceCitations: React.FC<Props> = ({ sources, verifiedAt }) => {
  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-4 pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          Fuentes oficiales verificadas en la web ({sources.length})
        </span>
        {verifiedAt && (
          <span className="font-mono-tabular">
            Verificado: {new Date(verifiedAt).toLocaleString("es-PY")} · Cero Retención
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {sources.map((src) => (
          <a
            key={src.url}
            href={src.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 hover:border-red-700/50 dark:hover:border-red-500/50 transition-colors text-xs"
          >
            <div className="min-w-0">
              <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                {src.title}
              </div>
              <div className="text-zinc-500 dark:text-zinc-400 truncate font-mono-tabular">
                {src.domain}
                {src.official ? " · Fuente Oficial PY" : " · Referencia Web"}
              </div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
          </a>
        ))}
      </div>
    </div>
  );
};
