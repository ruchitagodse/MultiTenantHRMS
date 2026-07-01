'use client';

import { useEffect, useRef } from 'react';
import { FormLabel } from '@/components/ui/workspace-primitives';

type AnnouncementRichTextEditorProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  helperText?: string;
  disabled?: boolean;
  errorText?: string | null;
};

const stripHtml = (value: string) => value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const FONT_SIZE_PRESETS = {
  sm: '0.875rem',
  md: '1rem',
  lg: '1.125rem',
  xl: '1.25rem'
} as const;

export function AnnouncementRichTextEditor({
  label,
  value,
  onChange,
  placeholder = 'Write the announcement body with formatting. You can bold, italicize, and adjust text size.',
  helperText = 'Formatting is stored as HTML and rendered safely on the portal side.',
  disabled = false,
  errorText = null
}: AnnouncementRichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const plainValue = stripHtml(value);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  const syncValue = () => {
    onChange(editorRef.current?.innerHTML ?? '');
  };

  const runCommand = (command: 'bold' | 'italic') => {
    if (disabled) {
      return;
    }
    editorRef.current?.focus();
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- isolated here until we replace the editor shell
    document.execCommand(command, false);
    syncValue();
  };

  const applyFontSize = (size: keyof typeof FONT_SIZE_PRESETS) => {
    if (disabled) {
      return;
    }

    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection || selection.rangeCount === 0) {
      return;
    }

    const range = selection.getRangeAt(0);
    if (range.collapsed || !editor.contains(range.commonAncestorContainer)) {
      return;
    }

    const fragment = range.extractContents();
    const wrapper = document.createElement('span');
    wrapper.style.fontSize = FONT_SIZE_PRESETS[size];
    wrapper.append(fragment);
    range.insertNode(wrapper);

    selection.removeAllRanges();
    syncValue();
  };

  const clearEditor = () => {
    if (disabled) {
      return;
    }
    if (editorRef.current) {
      editorRef.current.innerHTML = '';
    }
    onChange('');
  };

  return (
    <div className="space-y-2">
      <FormLabel>{label}</FormLabel>
      <div
        className="overflow-hidden rounded-[1.35rem] border bg-white"
        style={{ borderColor: errorText ? 'var(--danger)' : 'var(--border-strong)' }}
      >
        <div
          className="flex flex-wrap items-center gap-2 border-b bg-slate-50 px-3 py-2"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            className="rounded-xl border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[color:var(--brand-soft)] disabled:cursor-not-allowed disabled:opacity-50"
            type="button"
            disabled={disabled}
            onMouseDown={(event) => {
              event.preventDefault();
              runCommand('bold');
            }}
          >
            Bold
          </button>
          <button
            className="rounded-xl border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[color:var(--brand-soft)] disabled:cursor-not-allowed disabled:opacity-50"
            type="button"
            disabled={disabled}
            onMouseDown={(event) => {
              event.preventDefault();
              runCommand('italic');
            }}
          >
            Italic
          </button>
          <div className="ml-0 flex flex-wrap items-center gap-2 md:ml-2">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
              Size
            </span>
            {[
              ['sm', 'S'],
              ['md', 'M'],
              ['lg', 'L'],
              ['xl', 'XL']
            ].map(([size, labelText]) => (
              <button
                key={size}
                className="rounded-xl border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[color:var(--brand-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                type="button"
                disabled={disabled}
                onMouseDown={(event) => {
                  event.preventDefault();
                  applyFontSize(size as keyof typeof FONT_SIZE_PRESETS);
                }}
              >
                {labelText}
              </button>
            ))}
          </div>
          <button
            className="ml-auto rounded-xl px-3 py-1.5 text-xs font-semibold text-[color:var(--text-muted)] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            type="button"
            disabled={disabled}
            onMouseDown={(event) => {
              event.preventDefault();
              clearEditor();
            }}
          >
            Clear
          </button>
        </div>
        <div className="relative">
          {!plainValue ? (
            <span className="pointer-events-none absolute left-4 top-4 text-sm text-slate-400">
              {placeholder}
            </span>
          ) : null}
          <div
            ref={editorRef}
            aria-label={label}
            className="rich-text-editor min-h-[11rem] px-4 py-4 text-sm leading-7 text-slate-900 outline-none"
            contentEditable={!disabled}
            onInput={(event) => {
              onChange(event.currentTarget.innerHTML);
            }}
            suppressContentEditableWarning
          />
        </div>
      </div>
      <p className={`text-xs leading-5 ${errorText ? 'text-[color:var(--danger)]' : 'text-[color:var(--text-muted)]'}`}>
        {errorText ?? helperText}
      </p>
    </div>
  );
}
