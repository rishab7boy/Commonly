import { ArrowUpRight, Download } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';

interface IntroVideoPageProps {
  onOpenWebsite: () => void;
}

export function IntroVideoPage({ onOpenWebsite }: IntroVideoPageProps) {
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#050505] text-white">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-neutral-800 bg-black px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark size={28} />
          <span className="truncate text-sm font-extrabold tracking-[0.1em] text-white">
            COMMONLY
          </span>
          <span className="hidden text-xs text-neutral-400 sm:inline">
            Intro video (9:16)
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <a
            href="./commonly-intro-video.mp4?v=3"
            download="commonly-intro-video-9x16.mp4"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download MP4</span>
          </a>
          <a
            href="./commonly-intro-video.html?v=2"
            download="commonly-intro-video.html"
            className="hidden min-h-[38px] items-center gap-1.5 rounded-lg border border-neutral-700 bg-black px-3.5 text-xs font-semibold text-white transition-colors hover:border-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:inline-flex"
          >
            <span>HTML</span>
          </a>
          <button
            type="button"
            onClick={onOpenWebsite}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-neutral-700 bg-black px-3.5 text-xs font-semibold text-white transition-colors hover:border-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span>Open website</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="relative flex min-h-0 flex-1 items-center justify-center bg-[#050505] p-4">
        <video
          src="./commonly-intro-video.mp4?v=3"
          controls
          playsInline
          preload="metadata"
          aria-label="COMMONLY 42-second intro video preview"
          className="h-full max-h-[calc(100dvh-5.5rem)] w-auto max-w-full rounded-xl bg-black object-contain"
        />
      </main>
    </div>
  );
}
