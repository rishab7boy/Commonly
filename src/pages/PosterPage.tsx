import { useState } from 'react';
import { ArrowLeft, Check, Copy, Download, Loader2 } from 'lucide-react';
import { getApiUrl } from '../lib/apiBase';
import type { AppRoute } from '../types/commonly';

type PosterDay = 'day7' | 'day6' | 'day5' | 'day4' | 'day2' | 'day1';

interface PosterMeta {
  id: PosterDay;
  label: string;
  title: string;
  subtitle: string;
  src: string;
  alt: string;
  about: string;
  highlights: string[];
  caption: string;
}

const POSTERS: Record<PosterDay, PosterMeta> = {
  day7: {
    id: 'day7',
    label: 'Day 07/30',
    title: 'Week 1 Recap · 3 Lessons',
    subtitle: 'Building in public · Week 1 milestone poster',
    src: '/commonly-day7-poster.png',
    alt: 'Commonly Day 07/30 Building in Public poster — Week 1 Recap',
    about:
      'Day 07 marks one full week of building Commonly in public, turning feedback from comments into three concrete product lessons. Styled to match the Day 02–06 series system with a special “WEEK 1 · 7/30 ✓” milestone badge, cobalt highlight on “3 lessons.”, vertical connector dots through Lessons 1–3, midnight “WEEK 2 · UP NEXT” banner with cobalt arrow, and an exact 30-segment progress bar aligned symmetrically on Day 07.',
    highlights: [
      'Matches the series header (“BUILDING IN PUBLIC · DAY 07/30”), dark eyebrow pill, and cobalt highlight block on “3 lessons.” with clean line breathing room.',
      'Adds a subtle “WEEK 1 · 7/30 ✓” milestone pill badge, balanced 2-line subheading, vertical connector rail, and cobalt arrow inside the dark Week 2 banner.',
      'Aligns all 30 progress segments edge-to-edge with Days 1–6 in cobalt, Day 7 active in obsidian, and Days 8–30 in warm grey.',
    ],
    caption: `Week 1 done. 3 lessons.

Seven days of posting. The best ideas didn’t come from me—they came straight from your comments.

Lesson 1: One name per alert fixes most of it
Lesson 2: Routing can matter more than due dates
Lesson 3: Keep the tool list focused

Week 2 starts tomorrow: your ideas go in. Keep them coming.

Day 07/30 building Commonly in public.
Next up (Day 8): Meet the Commonly AI.

→ commonly.site
#BuildingInPublic #AppSec #DevSecOps #Startup`,
  },
  day6: {
    id: 'day6',
    label: 'Day 06/30',
    title: 'The “Routing” Problem',
    subtitle: 'Building in public · Redesigned to match Day 02–05',
    src: '/commonly-day6-poster.png',
    alt: 'Commonly Day 06/30 Building in Public poster — The Routing Problem',
    about:
      'Day 06 highlights how security alerts routed to the wrong person turn into noise. Rebuilt to match the exact Day 02–05 visual system: warm off-white dot-grid canvas, uppercase series header with cobalt “06”, obsidian eyebrow pill, cobalt highlight on “Wrong person.”, cobalt-topped card with vertical status connector, midnight “COMMONLY · ASSIGN” banner with checkmark, and an exact unclipped 30-segment progress bar on Day 06.',
    highlights: [
      'Matches the series header (“BUILDING IN PUBLIC · DAY 06/30”), dark obsidian eyebrow pill, and cobalt highlight block on “Wrong person.”',
      'Rebuilds the card with a cobalt top accent bar, vertical routing connector dots, and the midnight “COMMONLY · ASSIGN” banner with checkmark.',
      'Aligns all 30 progress segments symmetrically edge-to-edge with Days 1–5 in cobalt and Day 6 active in obsidian.',
    ],
    caption: `Right alert. Wrong person.

Server config problem → To: The designer
Leaked secret → To: On holiday
Login bug → To: The intern

An alert sent to the wrong person is just noise. In Commonly, every finding gets one named owner. Comments in one place.

Day 06/30 building Commonly in public.
Next up (Day 7): One week, what I learned.

→ commonly.site
#BuildingInPublic #AppSec #DevSecOps #Startup`,
  },
  day5: {
    id: 'day5',
    label: 'Day 05/30',
    title: 'The “Overdue” Problem',
    subtitle: 'Building in public · Redesigned to match Day 02 & Day 04',
    src: '/commonly-day5-poster.png',
    alt: 'Commonly Day 05/30 Building in Public poster — The Overdue Problem',
    about:
      'Day 05 shows how missed security deadlines quietly escalate from Day 0 to a customer-reported issue on Day 14. Rebuilt to match Day 02 and Day 04’s exact visual system: warm off-white dot-grid canvas, obsidian eyebrow pill, cobalt highlight on “still open.”, balanced 2-line subheading, vertical Day 0 → Day 3 → Day 14 connector, dark Commonly escalation banner, and an exact unclipped 30-segment progress bar on Day 05.',
    highlights: [
      'Matches the series header (“BUILDING IN PUBLIC · DAY 05/30”), obsidian eyebrow pill, and cobalt “still open.” highlight block.',
      'Balances the subheading cleanly across two lines with zero orphan words.',
      'Aligns all 30 progress segments symmetrically edge-to-edge with Days 1–4 in cobalt and Day 5 active in obsidian.',
    ],
    caption: `Due date: yesterday. Status: still open.

Day 0: Due date passes. Nobody notices.
Day 3: “We’ll do it Monday.”
Day 14: A customer finds it first.

Commonly tracks every due date. When a finding goes overdue, it is flagged and escalated by email or Slack.

Day 05/30 building Commonly in public.
Next up (Day 6): Who gets which alert?

→ commonly.site
#BuildingInPublic #AppSec #DevSecOps #Startup`,
  },
  day4: {
    id: 'day4',
    label: 'Day 04/30',
    title: 'The “Owner” Problem',
    subtitle: 'Building in public · Redesigned to match Day 02 & commonly.site',
    src: '/commonly-day4-poster.png',
    alt: 'Commonly Day 04/30 Building in Public poster — The Owner Problem',
    about:
      'Day 04 spotlights how unassigned security alerts bounce between Dev, Security, and Managers until no one fixes them. Rebuilt to match Day 02’s exact visual system: warm off-white dot-grid canvas, obsidian eyebrow pill, cobalt highlight on “nobody does.”, connected escalation flow, dark Commonly solution banner, and a clean, unclipped 30-day progress bar positioned accurately on Day 04.',
    highlights: [
      'Fixes top bar and eyebrow pill contrast to match Day 02 (“BUILDING IN PUBLIC · DAY 04/30” with cobalt 04).',
      'Adds a vertical status connector through Dev → Security → Manager and replaces the plain dark summary with Commonly’s real solution banner.',
      'Aligns all 30 progress segments symmetrically edge-to-edge with zero right-edge clipping and Day 04 active.',
    ],
    caption: `Everyone owns it. So nobody does.

Dev: “I thought security had it.”
Security: “I thought the dev had it.”
Manager: “Wait, what alert?”

In Commonly, every finding gets an owner and a due date. Overdue? It gets escalated by email or Slack.

Day 04/30 building Commonly in public.
Next up (Day 5): What happens when time runs out?

→ commonly.site
#BuildingInPublic #AppSec #DevSecOps #Startup`,
  },
  day2: {
    id: 'day2',
    label: 'Day 02/30',
    title: 'The “Later” Problem',
    subtitle: 'Building in public · Redesigned to match commonly.site',
    src: '/commonly-day2-poster.png',
    alt: 'Commonly Day 02/30 Building in Public poster — The Later Problem',
    about:
      'Day 02 calls out the most common reason security issues linger: leaving a “low priority” alert without an owner or deadline until it quietly grows into an incident. Styled directly after commonly.site with warm off-white framing, bold obsidian type, a connected Week 1 → Week 4 → Week 12 timeline, and electric cobalt blue highlights that draw the eye straight to the punchline and the fix.',
    highlights: [
      'Headline hook contrasts the relatable excuse (“We’ll fix it later.”) with a bold cobalt-blue highlight on “last words.”',
      'Visual timeline shows how an unassigned backlog item drifts from Week 1 to Week 4 and turns into a Week 12 incident.',
      'Bottom action bar shows the Commonly promise clearly: Owner assigned, due Friday, reminder Thursday.',
    ],
    caption: `“We’ll fix it later.” Famous last words.

Most security incidents don’t start as zero-days. They start as a “low priority” alert that got pushed to next sprint—no owner, no deadline, no follow-up.

Day 02/30 building Commonly in public: making sure every alert gets an owner, a due date, and a reminder before it turns into an incident.

Next up (Day 3): What “fix this first” really means.

→ commonly.site
#BuildingInPublic #AppSec #DevSecOps #Startup`,
  },
  day1: {
    id: 'day1',
    label: 'Day 01/30',
    title: 'Security First (Yes, Really)',
    subtitle: 'Building in public · Launch day poster',
    src: '/commonly-day1-poster.png',
    alt: 'Commonly Day 01/30 Building in Public poster',
    about:
      'Day 01 kicks off the 30-day Building in Public series by poking fun at alert fatigue—reading a critical alert, sighing, and closing the tab—and introducing Commonly’s mission to give every alert an owner and a clear first fix.',
    highlights: [
      'Sets the warm off-white and obsidian visual foundation for the 30-day series.',
      'Uses three everyday alert examples to show why priority matters.',
      'Ends with the Day 2 teaser to keep readers following the series.',
    ],
    caption: `Our security plan: read the alert, sigh, close the tab.

Ten alerts. Zero owners. Status: “we’ll look into it,” forever.

For the next 30 days I’m building Commonly in public—so every alert gets an owner and a clear fix.

→ commonly.site
#BuildingInPublic #CyberSecurity #DevSecOps`,
  },
};

export function PosterPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [selectedDay, setSelectedDay] = useState<PosterDay>('day7');
  const [downloading, setDownloading] = useState<'png' | 'jpg' | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const poster = POSTERS[selectedDay];

  const handleDownload = async (format: 'png' | 'jpg') => {
    setDownloading(format);
    setError(null);
    try {
      const url = getApiUrl(`/api/posters/${poster.id}?format=${format}`);
      const res = await fetch(url);
      if (!res.ok) throw new Error('Download failed. Please try again.');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `commonly-${poster.id}-poster.${format}`;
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

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(poster.caption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      setError('Could not copy caption automatically. Please select and copy it manually.');
    }
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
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
          <div
            role="tablist"
            aria-label="Select poster day"
            className="inline-flex rounded-xl border border-neutral-200 bg-neutral-100 p-1 dark:border-neutral-800 dark:bg-neutral-900"
          >
            {(['day7', 'day6', 'day5', 'day4', 'day2', 'day1'] as const).map((day) => (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={selectedDay === day}
                onClick={() => setSelectedDay(day)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selectedDay === day
                    ? 'bg-white text-neutral-950 shadow-sm dark:bg-[#0F172A] dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {POSTERS[day].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void handleDownload('png')}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:opacity-60 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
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
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-950 bg-white px-4 text-xs font-semibold text-neutral-950 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:opacity-60 dark:border-white dark:bg-neutral-950 dark:text-white dark:hover:bg-neutral-900"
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

      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-[#F7F5F0] dark:border-neutral-800">
            <img
              src={poster.src}
              alt={poster.alt}
              referrerPolicy="no-referrer"
              className="mx-auto block w-full max-w-xl h-auto"
            />
          </div>
          <p className="mt-3 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Recommended: <strong>PNG</strong> for crisp text on LinkedIn and X. <strong>JPG</strong> for smaller file size.
          </p>
        </div>

        <aside className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                {poster.label} · {poster.subtitle}
              </p>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
                {poster.title}
              </h1>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                About this poster
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                {poster.about}
              </p>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                What stands out
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                {poster.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-3 dark:border-neutral-800 dark:bg-[#0F172A]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Ready-to-post caption
              </h2>
              <button
                type="button"
                onClick={() => void handleCopyCaption()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-800 transition-colors hover:border-[#2563EB] hover:text-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] dark:border-neutral-700 dark:bg-[#090D16] dark:text-neutral-200 dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA]"
              >
                {copiedCaption ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Copy caption</span>
                  </>
                )}
              </button>
            </div>
            <pre className="whitespace-pre-wrap rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 font-sans text-xs leading-relaxed text-neutral-800 dark:border-neutral-800 dark:bg-[#090D16] dark:text-neutral-200">
              {poster.caption}
            </pre>
          </div>
        </aside>
      </div>
    </section>
  );
}
