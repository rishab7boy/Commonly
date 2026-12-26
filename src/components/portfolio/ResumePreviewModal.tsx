import { useEffect } from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import { formatFileSize, formatShortDate, normalizeExternalUrl } from '../../lib/portfolioStore';

interface ResumePreviewModalProps {
  open: boolean;
  onClose: () => void;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  uploadedAt?: string;
  blobUrl?: string | null;
  textContent?: string | null;
  externalUrl?: string;
}

export function ResumePreviewModal({
  open,
  onClose,
  fileName,
  fileType,
  fileSize,
  uploadedAt,
  blobUrl,
  textContent,
  externalUrl,
}: ResumePreviewModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isPdf = Boolean(
    blobUrl && (fileType?.includes('pdf') || fileName?.toLowerCase().endsWith('.pdf'))
  );
  const isText = Boolean(
    textContent !== null &&
      textContent !== undefined &&
      (fileType?.startsWith('text/') || fileName?.toLowerCase().endsWith('.txt'))
  );
  const normalizedExternal = externalUrl ? normalizeExternalUrl(externalUrl) : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/75 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Resume preview"
      onClick={onClose}
    >
      <div
        className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#0B0F17]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-neutral-950 dark:text-white">
              {fileName || 'Resume'}
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
              {fileSize ? formatFileSize(fileSize) : 'External link'}
              {uploadedAt ? ` · Uploaded ${formatShortDate(uploadedAt)}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {blobUrl && fileName && (
              <a
                href={blobUrl}
                download={fileName}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download</span>
              </a>
            )}
            {normalizedExternal && (
              <a
                href={normalizedExternal}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 whitespace-nowrap shrink-0 hover:border-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:border-neutral-400"
              >
                <span>Open Link</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close resume preview"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-300 text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-neutral-100 dark:bg-[#090D16]">
          {isPdf && blobUrl ? (
            <iframe
              src={blobUrl}
              title={fileName || 'Resume PDF'}
              className="h-full w-full border-0 bg-white"
            />
          ) : isText ? (
            <pre className="mx-auto max-w-3xl whitespace-pre-wrap px-6 py-8 font-mono text-xs leading-relaxed text-neutral-900 dark:text-neutral-100">
              {textContent}
            </pre>
          ) : (
            <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
              <FileText
                className="h-10 w-10 text-neutral-400 dark:text-neutral-500"
                aria-hidden="true"
              />
              <h3 className="mt-4 text-base font-semibold text-neutral-950 dark:text-white">
                {fileName ? 'Inline preview works best for PDF files' : 'Open external resume'}
              </h3>
              <p className="mt-2 max-w-md text-sm text-neutral-600 dark:text-neutral-400">
                {fileName
                  ? 'This file format cannot render inline in the browser. Download it directly to view the full formatting.'
                  : 'Your resume is hosted externally. Open the link below to view or download it.'}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {blobUrl && fileName && (
                  <a
                    href={blobUrl}
                    download={fileName}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download {fileName}</span>
                  </a>
                )}
                {normalizedExternal && (
                  <a
                    href={normalizedExternal}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 hover:border-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                  >
                    <span>Open Resume Link</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
