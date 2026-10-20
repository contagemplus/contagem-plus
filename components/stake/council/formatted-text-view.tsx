'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface FormattedTextViewProps {
  text?: string;
  className?: string;
  isPulpitMode?: boolean;
}

/**
 * Renderiza textos ricos formatados com suporte a:
 * - Negrito: **texto**
 * - Itálico: *texto*
 * - Sublinhado: <u>texto</u>
 * - Marcadores: • texto
 * - Lista numerada progressiva: 1. - 1.1. - 1.1.2.
 */
function renderInlineFormatted(raw: string): React.ReactNode {
  // Substitui tags <u>...</u>, **...**, *...*
  const parts: React.ReactNode[] = [];
  let remaining = raw;
  let keyIdx = 0;

  // Regex para capturar tags
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|<u>.*?<\/u>)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      parts.push(raw.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-bold text-on-surface">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('<u>') && token.endsWith('</u>')) {
      parts.push(
        <span key={`u-${keyIdx++}`} className="underline underline-offset-2">
          {token.slice(3, -4)}
        </span>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < raw.length) {
    parts.push(raw.slice(lastIndex));
  }

  return parts.length > 0 ? parts : raw;
}

export function FormattedTextView({
  text,
  className,
  isPulpitMode = false,
}: FormattedTextViewProps) {
  if (!text || !text.trim()) return null;

  const lines = text.split('\n');

  return (
    <div
      className={cn(
        'space-y-1.5 text-on-surface leading-relaxed select-text',
        isPulpitMode ? 'text-lg sm:text-xl font-medium' : 'text-sm sm:text-base',
        className
      )}
    >
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1.5" />;
        }

        // 1. Lista numerada progressiva (ex: 1. , 1.1. , 1.1.2.)
        const numMatch = line.match(/^(\s*)((?:\d+\.)+)\s*(.*)$/);
        if (numMatch) {
          const spacesCount = numMatch[1].length;
          const prefix = numMatch[2];
          const content = numMatch[3];
          // Nível de profundidade baseado nos pontos ou espaços
          const depth = prefix.split('.').filter(Boolean).length;
          const indentClass =
            depth === 1
              ? 'pl-0'
              : depth === 2
              ? 'pl-5 sm:pl-6'
              : 'pl-10 sm:pl-12';

          return (
            <div
              key={idx}
              className={cn('flex items-start gap-2.5', indentClass)}
            >
              <span className="inline-flex items-center justify-center font-bold text-primary bg-primary/10 rounded-md px-1.5 py-0.5 text-xs sm:text-sm shrink-0 border border-primary/20">
                {prefix}
              </span>
              <div className="flex-1 min-w-0 pt-0.5">
                {renderInlineFormatted(content)}
              </div>
            </div>
          );
        }

        // 2. Marcador de ponto (•)
        const bulletMatch = line.match(/^(\s*)•\s*(.*)$/);
        if (bulletMatch) {
          const content = bulletMatch[2];
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-2">
              <span className="text-primary font-extrabold text-base shrink-0 leading-none mt-1">
                •
              </span>
              <div className="flex-1 min-w-0">
                {renderInlineFormatted(content)}
              </div>
            </div>
          );
        }

        // 3. Parágrafo comum
        return (
          <p key={idx} className="break-words">
            {renderInlineFormatted(line)}
          </p>
        );
      })}
    </div>
  );
}
