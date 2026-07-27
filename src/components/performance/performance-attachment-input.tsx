'use client';

import { useState } from 'react';

export const PerformanceAttachmentInput = (input: {
  value: string;
  pending: boolean;
  onChange: (value: string) => void;
}) => {
  const [uploading, setUploading] = useState(false);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.set('file', file);
      const response = await fetch('/api/performance/attachments', {
        method: 'POST',
        body: formData,
        credentials: 'include'
      });
      const payload = (await response.json()) as {
        attachment?: { id: string; fileName: string };
        error?: string;
      };

      if (!response.ok || !payload.attachment) {
        throw new Error(payload.error ?? 'Attachment upload failed');
      }

      setFileName(payload.attachment.fileName);
      input.onChange(payload.attachment.id);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Attachment upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <input
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx"
        disabled={input.pending || uploading}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            void upload(file);
          }
          event.currentTarget.value = '';
        }}
        className="control-input min-w-[14rem]"
      />
      {fileName || input.value ? (
        <p className="text-xs text-slate-500">{fileName || 'Attachment selected'}</p>
      ) : null}
      {uploading ? <p className="text-xs text-slate-500">Uploading attachment...</p> : null}
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
};
