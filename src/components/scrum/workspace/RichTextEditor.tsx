'use client';

import { useEffect, useRef } from 'react';
import { FormLabel } from '@/components/ui/workspace-primitives';
import { stripHtml } from './scrum-workspace.utils';

// Lightweight contentEditable rich-text editor for project/story descriptions and acceptance
// criteria. document.execCommand is deprecated but has no drop-in React replacement without a new
// dependency; it is intentionally isolated here so it can be swapped later. The HTML produced is
// re-sanitized on the server (see sanitizeRichTextHtml in scrum-task-management.service.ts) before
// it is ever persisted or re-rendered.
type RichTextEditorProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  helperText?: string;
  minHeightClassName?: string;
  disabled?: boolean;
  errorText?: string | null;
  characterCount?: number;
  maxCharacters?: number;
};

export function RichTextEditor({
  label,
  value,
  onChange,
  placeholder,
  helperText = 'Add the project goal, scope, and important delivery notes. Formatting is saved with the project.',
  minHeightClassName = 'min-h-[11rem]',
  disabled = false,
  errorText = null,
  characterCount,
  maxCharacters
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const plainValue = stripHtml(value);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  const runCommand = (command: string) => {
    if (disabled) {
      return;
    }
    editorRef.current?.focus();
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- isolated here until the editor toolbar is replaced
    document.execCommand(command, false);
    onChange(editorRef.current?.innerHTML ?? '');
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
        <div className="flex flex-wrap items-center gap-2 border-b bg-slate-50 px-3 py-2" style={{ borderColor: 'var(--border)' }}>
          {[
            ['bold', 'Bold'],
            ['italic', 'Italic'],
            ['insertUnorderedList', 'Bullets'],
            ['insertOrderedList', 'Numbered']
          ].map(([command, text]) => (
            <button
              key={command}
              className="rounded-xl border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[color:var(--brand-soft)] disabled:cursor-not-allowed disabled:opacity-50"
              type="button"
              disabled={disabled}
              onMouseDown={(event) => {
                event.preventDefault();
                runCommand(command);
              }}
            >
              {text}
            </button>
          ))}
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
            className={`rich-text-editor ${minHeightClassName} px-4 py-4 text-sm leading-7 text-slate-900 outline-none`}
            contentEditable={!disabled}
            onInput={(event) => {
              onChange(event.currentTarget.innerHTML);
            }}
            suppressContentEditableWarning
          />
        </div>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className={`text-xs leading-5 ${errorText ? 'text-[color:var(--danger)]' : 'text-[color:var(--text-muted)]'}`}>
          {errorText ?? helperText}
        </p>
        {typeof characterCount === 'number' && typeof maxCharacters === 'number' ? (
          <p className={`text-xs leading-5 ${characterCount > maxCharacters ? 'text-[color:var(--danger)]' : 'text-[color:var(--text-muted)]'}`}>
            {characterCount}/{maxCharacters}
          </p>
        ) : null}
      </div>
    </div>
  );
}
