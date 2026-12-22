import { useState } from 'react';
import { ArrowLeft, Download, Loader2 } from 'lucide-react';
import { getApiUrl } from '../lib/apiBase';
import type { AppRoute } from '../types/commonly';

export function PosterPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [downloading, setDownloading] = useState<'png' | 'jpg' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDownload = async (format: 'png' | 'jpg') => {
    setDownloading(format);
    setError(null);
    try {
      const url = getApiUrl(`/api/posters/day1?format=${format}`);
      const res = await fetch(url);
      if (!res.ok) throw new Error('Download failed. Please try again.');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `commonly-day1-poster.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download image.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Commonly</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void handleDownload('png')}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            {downloading === 'png' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Download PNG</span>
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void handleDownload('jpg')}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-neutral-950 bg-white px-4 text-xs font-semibold text-neutral-950 hover:bg-neutral-100 disabled:opacity-60 dark:border-white dark:bg-neutral-950 dark:text-white dark:hover:bg-neutral-900"
          >
            {downloading === 'jpg' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Download JPG</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-[#F7F5F0] dark:border-neutral-800">
        <img
          src="/commonly-day1-poster.png"
          alt="Commonly Day 01/30 Building in Public poster"
          referrerPolicy="no-referrer"
          className="mx-auto block w-full max-w-xl h-auto"
        />
      </div>

      <p className="mt-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
        Recommended: <strong>PNG</strong> for crisp text on LinkedIn and X. <strong>JPG</strong> for smaller file size.
      </p>
    </section>
  );
}
