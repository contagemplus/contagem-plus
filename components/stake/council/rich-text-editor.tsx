'use client';

import React, { useRef, useState, useCallback, useEffect } from 'react';
import { MaterialSymbol } from '@/components/design-system';
import { cn } from '@/lib/utils';

export interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  helperText?: string;
  minRows?: number;
  id?: string;
  className?: string;
}

/**
 * Utilitário para manipular listas progressivas e indentação.
 * Suporta formatos como:
 * 1. Ponto
 *   1.1. Subponto
 *     1.1.1. Sub-subponto
 */
function parseNumberedPrefix(line: string): {
  indent: string;
  prefix: string;
  numbers: number[];
  rest: string;
} | null {
  const match = line.match(/^(\s*)((?:\d+\.)+)\s*(.*)$/);
  if (!match) return null;
  const indent = match[1];
  const prefix = match[2];
  const parts = prefix
    .split('.')
    .filter(Boolean)
    .map((n) => parseInt(n, 10));
  const rest = match[3];
  return { indent, prefix, numbers: parts, rest };
}

function getNextNumberedPrefix(numbers: number[]): string {
  if (numbers.length === 0) return '1. ';
  const nextNumbers = [...numbers];
  nextNumbers[nextNumbers.length - 1] += 1;
  return nextNumbers.join('.') + '. ';
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Digite aqui...',
  label,
  helperText,
  minRows = 3,
  id,
  className,
}: RichTextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [isFocused, setIsFocused] = useState(false);

  // Insere marcação ao redor da seleção ou na posição do cursor
  const applyInlineWrap = useCallback(
    (prefix: string, suffix: string, defaultPlaceholder = '') => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const text = textarea.value;

      const selected = text.slice(start, end) || defaultPlaceholder;
      const replacement = `${prefix}${selected}${suffix}`;

      const newText = text.slice(0, start) + replacement + text.slice(end);
      onChange(newText);

      setTimeout(() => {
        textarea.focus();
        if (start === end && !defaultPlaceholder) {
          textarea.setSelectionRange(start + prefix.length, start + prefix.length);
        } else {
          textarea.setSelectionRange(
            start + prefix.length,
            start + prefix.length + selected.length
          );
        }
      }, 0);
    },
    [onChange]
  );

  // Aplica negrito
  const handleBold = () => applyInlineWrap('**', '**', 'texto em negrito');

  // Aplica itálico
  const handleItalic = () => applyInlineWrap('*', '*', 'texto em itálico');

  // Aplica sublinhado
  const handleUnderline = () => applyInlineWrap('<u>', '</u>', 'texto sublinhado');

  // Alterna bullet points na linha atual ou nas linhas selecionadas
  const handleBulletList = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;

    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    let lineEnd = text.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = text.length;

    const selectedLines = text.slice(lineStart, lineEnd).split('\n');
    const allBulleted = selectedLines.every((l) => l.trimStart().startsWith('• '));

    const modifiedLines = selectedLines.map((line) => {
      if (allBulleted) {
        return line.replace(/^(\s*)•\s*/, '$1');
      } else {
        const indentMatch = line.match(/^(\s*)/);
        const indent = indentMatch ? indentMatch[1] : '';
        const cleanLine = line.replace(/^(\s*)(?:•\s*|(?:\d+\.)+\s*)/, '');
        return `${indent}• ${cleanLine}`;
      }
    });

    const replacement = modifiedLines.join('\n');
    const newText = text.slice(0, lineStart) + replacement + text.slice(lineEnd);
    onChange(newText);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(lineStart, lineStart + replacement.length);
    }, 0);
  }, [onChange]);

  // Alterna lista numerada progressiva (ex: 1. - 1.1. - 1.1.2.)
  const handleNumberedList = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;

    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    let lineEnd = text.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = text.length;

    const currentLine = text.slice(lineStart, lineEnd);
    const parsed = parseNumberedPrefix(currentLine);

    let replacement: string;
    if (parsed) {
      // Já é numerado -> remove numeração
      replacement = parsed.indent + parsed.rest;
    } else {
      // Verifica linha anterior para continuar sequência
      let nextPrefix = '1. ';
      if (lineStart > 0) {
        const prevLineStart = text.lastIndexOf('\n', lineStart - 2) + 1;
        const prevLine = text.slice(prevLineStart, lineStart - 1);
        const prevParsed = parseNumberedPrefix(prevLine);
        if (prevParsed) {
          nextPrefix = getNextNumberedPrefix(prevParsed.numbers);
        }
      }
      const cleanLine = currentLine.replace(/^(\s*)(?:•\s*)/, '');
      replacement = `${nextPrefix}${cleanLine}`;
    }

    const newText = text.slice(0, lineStart) + replacement + text.slice(lineEnd);
    onChange(newText);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        lineStart + replacement.length,
        lineStart + replacement.length
      );
    }, 0);
  }, [onChange]);

  // Aumentar recuo (aumenta profundidade: 1. -> 1.1. ou adiciona espaços)
  const handleIncreaseIndent = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;

    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    let lineEnd = text.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = text.length;

    const currentLine = text.slice(lineStart, lineEnd);
    const parsed = parseNumberedPrefix(currentLine);

    let replacement: string;
    if (parsed) {
      // Transforma 1. em 1.1. ou 1.1. em 1.1.1.
      const newNumbers = [...parsed.numbers, 1];
      replacement = `${parsed.indent}  ${newNumbers.join('.')}. ${parsed.rest}`;
    } else {
      replacement = `  ${currentLine}`;
    }

    const newText = text.slice(0, lineStart) + replacement + text.slice(lineEnd);
    onChange(newText);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(lineStart, lineStart + replacement.length);
    }, 0);
  }, [onChange]);

  // Diminuir recuo (diminui profundidade: 1.1.1. -> 1.1. -> 1.)
  const handleDecreaseIndent = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;

    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    let lineEnd = text.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = text.length;

    const currentLine = text.slice(lineStart, lineEnd);
    const parsed = parseNumberedPrefix(currentLine);

    let replacement = currentLine;
    if (parsed) {
      if (parsed.numbers.length > 1) {
        const newNumbers = parsed.numbers.slice(0, -1);
        const newIndent = parsed.indent.slice(2);
        replacement = `${newIndent}${newNumbers.join('.')}. ${parsed.rest}`;
      } else {
        replacement = `${parsed.indent}${parsed.rest}`;
      }
    } else if (currentLine.startsWith('  ')) {
      replacement = currentLine.slice(2);
    }

    const newText = text.slice(0, lineStart) + replacement + text.slice(lineEnd);
    onChange(newText);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(lineStart, lineStart + replacement.length);
    }, 0);
  }, [onChange]);

  // Enter inteligente: continua lista progressiva ou bullet
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const cursor = textarea.selectionStart;
      const text = textarea.value;
      const lineStart = text.lastIndexOf('\n', cursor - 1) + 1;
      const currentLine = text.slice(lineStart, cursor);

      // 1. Lista numerada
      const parsed = parseNumberedPrefix(currentLine);
      if (parsed) {
        e.preventDefault();
        if (!parsed.rest.trim()) {
          // Linha vazia -> encerra a lista
          const newText = text.slice(0, lineStart) + text.slice(cursor);
          onChange(newText);
          setTimeout(() => {
            textarea.setSelectionRange(lineStart, lineStart);
          }, 0);
        } else {
          // Próximo item na sequência
          const nextPrefix = getNextNumberedPrefix(parsed.numbers);
          const insertion = `\n${parsed.indent}${nextPrefix}`;
          const newText = text.slice(0, cursor) + insertion + text.slice(cursor);
          onChange(newText);
          setTimeout(() => {
            const nextCursor = cursor + insertion.length;
            textarea.setSelectionRange(nextCursor, nextCursor);
          }, 0);
        }
        return;
      }

      // 2. Marcador bullet
      const bulletMatch = currentLine.match(/^(\s*)•\s*(.*)$/);
      if (bulletMatch) {
        e.preventDefault();
        const indent = bulletMatch[1];
        const rest = bulletMatch[2];
        if (!rest.trim()) {
          // Bullet vazio -> encerra lista
          const newText = text.slice(0, lineStart) + text.slice(cursor);
          onChange(newText);
          setTimeout(() => {
            textarea.setSelectionRange(lineStart, lineStart);
          }, 0);
        } else {
          const insertion = `\n${indent}• `;
          const newText = text.slice(0, cursor) + insertion + text.slice(cursor);
          onChange(newText);
          setTimeout(() => {
            const nextCursor = cursor + insertion.length;
            textarea.setSelectionRange(nextCursor, nextCursor);
          }, 0);
        }
        return;
      }
    }

    // Atalhos rápidos de teclado
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleBold();
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        handleItalic();
      } else if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        handleUnderline();
      }
    }

    // Tab / Shift+Tab para recuo
    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        handleDecreaseIndent();
      } else {
        handleIncreaseIndent();
      }
    }
  };

  return (
    <div className={cn('w-full flex flex-col gap-1.5', className)}>
      {label && (
        <label
          htmlFor={id}
          className="text-xs sm:text-sm font-semibold text-on-surface"
        >
          {label}
        </label>
      )}

      <div
        className={cn(
          'relative w-full rounded-2xl border transition-all overflow-hidden bg-surface flex flex-col',
          isFocused
            ? 'border-primary ring-2 ring-primary/15 shadow-xs'
            : 'border-outline-variant/60 hover:border-outline-variant'
        )}
      >
        {/* Barra de Ferramentas Moderna e Tátil */}
        <div
          className={cn(
            'flex items-center flex-wrap gap-1 px-2.5 py-1.5 border-b border-outline-variant/30 bg-surface-container-lowest transition-colors',
            isFocused ? 'opacity-100' : 'opacity-90'
          )}
        >
          {/* Negrito */}
          <button
            type="button"
            onClick={handleBold}
            title="Negrito (Ctrl+B)"
            aria-label="Negrito"
            className="min-w-[36px] min-h-[36px] sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container-high active:bg-surface-container-highest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors cursor-pointer"
          >
            <MaterialSymbol name="format_bold" size={18} />
          </button>

          {/* Itálico */}
          <button
            type="button"
            onClick={handleItalic}
            title="Itálico (Ctrl+I)"
            aria-label="Itálico"
            className="min-w-[36px] min-h-[36px] sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container-high active:bg-surface-container-highest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors cursor-pointer"
          >
            <MaterialSymbol name="format_italic" size={18} />
          </button>

          {/* Sublinhado */}
          <button
            type="button"
            onClick={handleUnderline}
            title="Sublinhado (Ctrl+U)"
            aria-label="Sublinhado"
            className="min-w-[36px] min-h-[36px] sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container-high active:bg-surface-container-highest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors cursor-pointer"
          >
            <MaterialSymbol name="format_underlined" size={18} />
          </button>

          <div className="w-[1px] h-5 bg-outline-variant/40 mx-1" />

          {/* Lista com Marcadores */}
          <button
            type="button"
            onClick={handleBulletList}
            title="Lista com Marcadores (•)"
            aria-label="Lista com Marcadores"
            className="min-w-[36px] min-h-[36px] sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container-high active:bg-surface-container-highest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors cursor-pointer"
          >
            <MaterialSymbol name="format_list_bulleted" size={18} />
          </button>

          {/* Lista Numerada Progressiva */}
          <button
            type="button"
            onClick={handleNumberedList}
            title="Lista Numerada Progressiva (1. - 1.1. - 1.1.2.)"
            aria-label="Lista Numerada Progressiva"
            className="min-w-[36px] min-h-[36px] sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container-high active:bg-surface-container-highest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors cursor-pointer"
          >
            <MaterialSymbol name="format_list_numbered" size={18} />
          </button>

          <div className="w-[1px] h-5 bg-outline-variant/40 mx-1" />

          {/* Aumentar Recuo */}
          <button
            type="button"
            onClick={handleIncreaseIndent}
            title="Aumentar Recuo (Tab / Nível 1.1)"
            aria-label="Aumentar Recuo"
            className="min-w-[36px] min-h-[36px] sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container-high active:bg-surface-container-highest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors cursor-pointer"
          >
            <MaterialSymbol name="format_indent_increase" size={18} />
          </button>

          {/* Diminuir Recuo */}
          <button
            type="button"
            onClick={handleDecreaseIndent}
            title="Diminuir Recuo (Shift+Tab)"
            aria-label="Diminuir Recuo"
            className="min-w-[36px] min-h-[36px] sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container-high active:bg-surface-container-highest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors cursor-pointer"
          >
            <MaterialSymbol name="format_indent_decrease" size={18} />
          </button>

          <div className="ml-auto text-[10px] text-on-surface-variant font-medium hidden sm:block">
            Lista progressiva: 1 · 1.1 · 1.1.2
          </div>
        </div>

        {/* Textarea com autocontrole */}
        <textarea
          ref={textareaRef}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={minRows}
          className="w-full p-3 sm:p-3.5 text-xs sm:text-sm text-on-surface placeholder:text-on-surface-variant/50 bg-transparent resize-y outline-none leading-relaxed font-sans"
        />
      </div>

      {helperText && (
        <span className="text-[11px] text-on-surface-variant leading-tight">
          {helperText}
        </span>
      )}
    </div>
  );
}
