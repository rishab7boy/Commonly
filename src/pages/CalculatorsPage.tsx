import { useEffect, useMemo, useState } from 'react';
import { Copy, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { PracticalToolsTabs } from '../components/PracticalToolsTabs';
import {
  calculateCGPA,
  calculateSGPA,
  calculateTargetCGPA,
  DEFAULT_GRADE_SCALE,
  type GradeScaleEntry,
  type SemesterRow,
  type SubjectRow,
} from '../utils/calculatorMath';

type CalcTab =
  | 'sgpa'
  | 'cgpa'
  | 'target'
  | 'percentage'
  | 'attendance'
  | 'study'
  | 'grade-converter'
  | 'unit-age-date'
  | 'word-counter'
  | 'checklist';

interface CalculatorsPageProps {
  initialTab?: string;
  prefill?: Record<string, string>;
  onToast: (text: string, variant?: 'success' | 'error' | 'info') => void;
}

const STORAGE_KEY = 'commonly_calculators_v1';

const DEFAULT_SUBJECTS: SubjectRow[] = [
  { id: 's1', name: 'Mathematics', credits: '4', grade: 'A+', marks: '86' },
  { id: 's2', name: 'Computer Science', credits: '4', grade: 'O', marks: '92' },
  { id: 's3', name: 'Physics', credits: '3', grade: 'A', marks: '75' },
  { id: 's4', name: 'Communication', credits: '2', grade: 'A+', marks: '84' },
];

const DEFAULT_SEMESTERS: SemesterRow[] = [
  { id: 'sem1', label: 'Sem 1', sgpa: '8.2', credits: '22' },
  { id: 'sem2', label: 'Sem 2', sgpa: '8.5', credits: '22' },
  { id: 'sem3', label: 'Sem 3', sgpa: '8.7', credits: '24' },
  { id: 'sem4', label: 'Sem 4', sgpa: '8.9', credits: '24' },
];

const DEFAULT_CHECKLIST = [
  { id: 'c1', category: 'Scholarship', label: 'Recent passport-size photograph', done: false },
  { id: 'c2', category: 'Scholarship', label: 'Previous exam marksheet / transcript', done: false },
  { id: 'c3', category: 'Scholarship', label: 'Institution bonafide / enrollment letter', done: false },
  { id: 'c4', category: 'Scholarship', label: 'Family income certificate (if required by notice)', done: false },
  { id: 'c5', category: 'Admission', label: 'Valid photo ID proof', done: false },
  { id: 'c6', category: 'Admission', label: 'Transfer / migration certificate (if applicable)', done: false },
];

const VALID_TABS: CalcTab[] = [
  'sgpa',
  'cgpa',
  'target',
  'percentage',
  'attendance',
  'study',
  'grade-converter',
  'unit-age-date',
  'word-counter',
  'checklist',
];

export function CalculatorsPage({ initialTab, prefill, onToast }: CalculatorsPageProps) {
  const [activeTab, setActiveTab] = useState<CalcTab>(() =>
    VALID_TABS.includes(initialTab as CalcTab) ? (initialTab as CalcTab) : 'sgpa'
  );

  const [saveLocal, setSaveLocal] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`${STORAGE_KEY}_optin`) === 'true';
    } catch {
      return false;
    }
  });

  // Load saved state ONLY if user opted in previously
  const loadSaved = () => {
    try {
      if (localStorage.getItem(`${STORAGE_KEY}_optin`) !== 'true') return null;
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const saved = useMemo(loadSaved, []);

  // SGPA state
  const [sgpaMode, setSgpaMode] = useState<'grade' | 'marks'>(saved?.sgpaMode ?? 'grade');
  const [gradeScale, setGradeScale] = useState<GradeScaleEntry[]>(
    saved?.gradeScale ?? DEFAULT_GRADE_SCALE
  );
  const [showScaleEditor, setShowScaleEditor] = useState(false);
  const [subjects, setSubjects] = useState<SubjectRow[]>(saved?.subjects ?? DEFAULT_SUBJECTS);

  // CGPA state
  const [semesters, setSemesters] = useState<SemesterRow[]>(saved?.semesters ?? DEFAULT_SEMESTERS);

  // Target CGPA planner state
  const [totalSemesters, setTotalSemesters] = useState<string>(
    prefill?.totalSemesters || saved?.totalSemesters || '8'
  );
  const [targetCgpa, setTargetCgpa] = useState<string>(
    prefill?.targetCgpa || saved?.targetCgpa || '9'
  );
  const [creditsPerRemaining, setCreditsPerRemaining] = useState<string>(
    saved?.creditsPerRemaining || ''
  );
  const [whatIfNextSgpa, setWhatIfNextSgpa] = useState<number>(9.0);

  // CGPA to % state
  const [pctCgpa, setPctCgpa] = useState<string>(saved?.pctCgpa ?? '8.5');
  const [pctMultiplier, setPctMultiplier] = useState<string>(saved?.pctMultiplier ?? '9.5');

  // Practical tools persisted states
  const [attendanceAttended, setAttendanceAttended] = useState<string>(
    saved?.attendanceAttended ?? '28'
  );
  const [attendanceTotal, setAttendanceTotal] = useState<string>(saved?.attendanceTotal ?? '40');
  const [attendanceTarget, setAttendanceTarget] = useState<string>(
    saved?.attendanceTarget ?? '75'
  );
  const [exams, setExams] = useState<Array<{ id: string; subject: string; date: string }>>(
    saved?.exams ?? []
  );
  const [studyTasks, setStudyTasks] = useState<Array<{ id: string; title: string; done: boolean }>>(
    saved?.studyTasks ?? []
  );
  const [checklistItems, setChecklistItems] = useState<
    Array<{ id: string; category: string; label: string; done: boolean }>
  >(saved?.checklistItems ?? DEFAULT_CHECKLIST);

  useEffect(() => {
    if (VALID_TABS.includes(initialTab as CalcTab)) {
      setActiveTab(initialTab as CalcTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (prefill?.targetCgpa) setTargetCgpa(prefill.targetCgpa);
    if (prefill?.totalSemesters) setTotalSemesters(prefill.totalSemesters);
  }, [prefill]);

  // Save to localStorage strictly when opted in
  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_optin`, saveLocal ? 'true' : 'false');
      if (saveLocal) {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            sgpaMode,
            gradeScale,
            subjects,
            semesters,
            totalSemesters,
            targetCgpa,
            creditsPerRemaining,
            pctCgpa,
            pctMultiplier,
            attendanceAttended,
            attendanceTotal,
            attendanceTarget,
            exams,
            studyTasks,
            checklistItems,
          })
        );
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [
    saveLocal,
    sgpaMode,
    gradeScale,
    subjects,
    semesters,
    totalSemesters,
    targetCgpa,
    creditsPerRemaining,
    pctCgpa,
    pctMultiplier,
    attendanceAttended,
    attendanceTotal,
    attendanceTarget,
    exams,
    studyTasks,
    checklistItems,
  ]);

  const handleClearAllData = () => {
    setSaveLocal(false);
    setSgpaMode('grade');
    setGradeScale(DEFAULT_GRADE_SCALE);
    setSubjects(DEFAULT_SUBJECTS);
    setSemesters(DEFAULT_SEMESTERS);
    setTotalSemesters('8');
    setTargetCgpa('9');
    setCreditsPerRemaining('');
    setWhatIfNextSgpa(9);
    setPctCgpa('8.5');
    setPctMultiplier('9.5');
    setAttendanceAttended('0');
    setAttendanceTotal('1');
    setAttendanceTarget('75');
    setExams([]);
    setStudyTasks([]);
    setChecklistItems(DEFAULT_CHECKLIST);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(`${STORAGE_KEY}_optin`);
    } catch {
      // ignore
    }
    onToast('Calculator data cleared from this device.', 'info');
  };

  const copyResult = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast('Result copied to clipboard.', 'success');
    } catch {
      onToast('Could not copy automatically.', 'error');
    }
  };

  const sgpaCalc = useMemo(
    () => calculateSGPA(subjects, sgpaMode, gradeScale),
    [subjects, sgpaMode, gradeScale]
  );

  const cgpaCalc = useMemo(() => calculateCGPA(semesters), [semesters]);

  // Average credits completed so far (default for remaining semesters)
  const avgCreditsCompleted = useMemo(() => {
    if (cgpaCalc.validSemesters.length === 0) return 22;
    if (cgpaCalc.equalWeightUsed) return 22;
    return Math.round(cgpaCalc.totalCredits / cgpaCalc.validSemesters.length);
  }, [cgpaCalc]);

  const effectiveRemainingCreditsPerSem = Number(creditsPerRemaining) || avgCreditsCompleted;

  const targetCalc = useMemo(() => {
    return calculateTargetCGPA({
      totalSemesters: Number(totalSemesters) || 8,
      completed: cgpaCalc.validSemesters.map((s) => ({
        sgpa: s.sgpa,
        credits: cgpaCalc.equalWeightUsed ? effectiveRemainingCreditsPerSem : s.credits,
      })),
      targetCgpa: Number(targetCgpa) || 9,
      creditsPerRemaining: effectiveRemainingCreditsPerSem,
    });
  }, [totalSemesters, cgpaCalc, targetCgpa, effectiveRemainingCreditsPerSem]);

  // Live what-if projection when changing next semester SGPA slider
  const whatIfFinalCgpa = useMemo(() => {
    if (targetCalc.status === 'invalid' || targetCalc.remainingSemesters <= 0) {
      return targetCalc.currentCgpa;
    }
    const nextPts = whatIfNextSgpa * effectiveRemainingCreditsPerSem;
    const futureOtherCredits =
      Math.max(0, targetCalc.remainingSemesters - 1) * effectiveRemainingCreditsPerSem;
    const assumedRestSgpa = Math.max(0, Math.min(10, targetCalc.requiredSgpa));
    const projectedPts =
      targetCalc.earnedPoints + nextPts + assumedRestSgpa * futureOtherCredits;
    return targetCalc.totalCredits > 0 ? projectedPts / targetCalc.totalCredits : 0;
  }, [targetCalc, whatIfNextSgpa, effectiveRemainingCreditsPerSem]);

  const pctValue = Number(pctCgpa);
  const multValue = Number(pctMultiplier);
  const convertedPercent =
    Number.isFinite(pctValue) &&
    pctValue >= 0 &&
    pctValue <= 10 &&
    Number.isFinite(multValue) &&
    multValue > 0 &&
    multValue <= 20
      ? Math.min(100, pctValue * multValue)
      : null;

  // Progress Ring SVG math for Target CGPA
  const ringProgress = Math.max(
    0,
    Math.min(1, (Number(targetCgpa) || 10) > 0 ? targetCalc.currentCgpa / (Number(targetCgpa) || 10) : 0)
  );
  const ringCircumference = 2 * Math.PI * 42;

  const tabs: Array<{ id: CalcTab; label: string }> = [
    { id: 'sgpa', label: 'SGPA' },
    { id: 'cgpa', label: 'CGPA' },
    { id: 'target', label: 'Target CGPA' },
    { id: 'percentage', label: 'CGPA to %' },
    { id: 'attendance', label: 'Attendance' },
    { id: 'study', label: 'Countdown & Study' },
    { id: 'grade-converter', label: 'Grade Converter' },
    { id: 'unit-age-date', label: 'Unit / Age / Date' },
    { id: 'word-counter', label: 'Word Counter' },
    { id: 'checklist', label: 'Doc Checklist' },
  ];

  // Inline SVG Trend Chart geometry for CGPA tab
  const trendChart = useMemo(() => {
    const pts = cgpaCalc.validSemesters;
    if (pts.length === 0) return null;
    const width = 420;
    const height = 160;
    const padX = 28;
    const padY = 20;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    const coords = pts.map((p, i) => {
      const x = pts.length === 1 ? width / 2 : padX + (i / (pts.length - 1)) * usableW;
      const y = padY + (1 - Math.max(0, Math.min(10, p.sgpa)) / 10) * usableH;
      return { ...p, x, y };
    });

    const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    return { width, height, padX, padY, usableH, coords, pathD };
  }, [cgpaCalc.validSemesters]);

  return (
    <div className="animate-fade-up mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
            STUDENT CALCULATORS &amp; PRACTICAL TOOLS
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
            Plan grades, attendance, and everyday numbers
          </h1>
          <p className="text-base text-neutral-600 dark:text-neutral-300">
            Every calculator runs 100% locally in your browser. Nothing is sent to any server.
          </p>
        </div>

        <button
          type="button"
          onClick={handleClearAllData}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-100 dark:hover:border-white"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Clear my data</span>
        </button>
      </div>

      {/* Privacy & Disclaimer bar */}
      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-sm sm:flex-row sm:items-center sm:justify-between dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex items-start gap-2.5 text-neutral-700 dark:text-neutral-300">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-neutral-950 dark:text-white" aria-hidden="true" />
          <p>
            <strong>Estimates only:</strong> Calculators give estimates, not official results. Always verify formulas with your university&apos;s official rules.
          </p>
        </div>

        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-neutral-900 dark:text-neutral-100">
          <input
            type="checkbox"
            checked={saveLocal}
            onChange={(e) => {
              setSaveLocal(e.target.checked);
              onToast(
                e.target.checked
                  ? 'Saving calculator entries locally on this device.'
                  : 'Local saving turned off.',
                'info'
              );
            }}
            className="h-4 w-4 accent-neutral-950 dark:accent-white"
          />
          <span>Save on this device</span>
        </label>
      </div>

      {/* Scrollable Tabs */}
      <div
        role="tablist"
        aria-label="Calculator and practical tool tabs"
        className="mt-8 flex flex-wrap gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-300 dark:hover:border-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="mt-8">
        {/* TAB A: SGPA CALCULATOR */}
        {activeTab === 'sgpa' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-2xl border border-neutral-200 bg-white p-6 space-y-5 dark:border-neutral-800 dark:bg-[#121212]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-neutral-950 dark:text-white">SGPA Calculator</h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSgpaMode('grade')}
                    className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
                      sgpaMode === 'grade'
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'border border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    Enter Grades
                  </button>
                  <button
                    type="button"
                    onClick={() => setSgpaMode('marks')}
                    className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
                      sgpaMode === 'marks'
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'border border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    Enter Marks
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowScaleEditor((prev) => !prev)}
                    className="min-h-[36px] rounded-lg border border-neutral-300 px-3 text-xs font-medium dark:border-neutral-700"
                  >
                    {showScaleEditor ? 'Hide scale' : 'Edit grade scale'}
                  </button>
                </div>
              </div>

              {showScaleEditor && (
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-3 dark:border-neutral-800 dark:bg-[#0A0A0A]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                      Editable grade-point &amp; marks table
                    </p>
                    <button
                      type="button"
                      onClick={() => setGradeScale(DEFAULT_GRADE_SCALE)}
                      className="text-xs underline text-neutral-600 dark:text-neutral-400"
                    >
                      Reset default
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {gradeScale.map((row, idx) => (
                      <div key={row.grade} className="rounded-lg border border-neutral-200 bg-white p-2.5 space-y-1.5 dark:border-neutral-800 dark:bg-[#121212]">
                        <p className="text-xs font-bold">{row.grade}</p>
                        <label className="block text-[11px] text-neutral-500">
                          Points
                          <input
                            type="number"
                            min={0}
                            max={10}
                            step="0.5"
                            value={row.points}
                            onChange={(e) => {
                              const next = [...gradeScale];
                              next[idx] = { ...row, points: Number(e.target.value) };
                              setGradeScale(next);
                            }}
                            className="mt-0.5 w-full rounded border border-neutral-300 bg-transparent px-1.5 py-1 font-mono text-xs tabular-nums dark:border-neutral-700"
                          />
                        </label>
                        <label className="block text-[11px] text-neutral-500">
                          Min marks
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={row.minMarks}
                            onChange={(e) => {
                              const next = [...gradeScale];
                              next[idx] = { ...row, minMarks: Number(e.target.value) };
                              setGradeScale(next);
                            }}
                            className="mt-0.5 w-full rounded border border-neutral-300 bg-transparent px-1.5 py-1 font-mono text-xs tabular-nums dark:border-neutral-700"
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {subjects.map((row, idx) => (
                  <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      aria-label={`Subject ${idx + 1} name`}
                      placeholder={`Subject ${idx + 1} (optional)`}
                      value={row.name}
                      onChange={(e) =>
                        setSubjects((prev) =>
                          prev.map((x) => (x.id === row.id ? { ...x, name: e.target.value } : x))
                        )
                      }
                      className="col-span-5 sm:col-span-5 min-h-[44px] rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                    />
                    <input
                      type="number"
                      min={0.5}
                      max={40}
                      step="0.5"
                      aria-label={`Subject ${idx + 1} credits`}
                      placeholder="Credits"
                      value={row.credits}
                      onChange={(e) =>
                        setSubjects((prev) =>
                          prev.map((x) => (x.id === row.id ? { ...x, credits: e.target.value } : x))
                        )
                      }
                      className="col-span-3 min-h-[44px] rounded-xl border border-neutral-300 bg-white px-2.5 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                    />
                    {sgpaMode === 'grade' ? (
                      <select
                        aria-label={`Subject ${idx + 1} grade`}
                        value={row.grade}
                        onChange={(e) =>
                          setSubjects((prev) =>
                            prev.map((x) => (x.id === row.id ? { ...x, grade: e.target.value } : x))
                          )
                        }
                        className="col-span-3 min-h-[44px] rounded-xl border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                      >
                        {gradeScale.map((g) => (
                          <option key={g.grade} value={g.grade}>
                            {g.grade} ({g.points})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label={`Subject ${idx + 1} marks`}
                        placeholder="Marks"
                        value={row.marks}
                        onChange={(e) =>
                          setSubjects((prev) =>
                            prev.map((x) => (x.id === row.id ? { ...x, marks: e.target.value } : x))
                          )
                        }
                        className="col-span-3 min-h-[44px] rounded-xl border border-neutral-300 bg-white px-2.5 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                      />
                    )}
                    <button
                      type="button"
                      aria-label={`Remove subject ${idx + 1}`}
                      disabled={subjects.length <= 1}
                      onClick={() => setSubjects((prev) => prev.filter((x) => x.id !== row.id))}
                      className="col-span-1 flex min-h-[44px] items-center justify-center rounded-xl border border-neutral-200 disabled:opacity-30 dark:border-neutral-700"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSubjects((prev) => [
                      ...prev,
                      { id: `s-${Date.now()}`, name: '', credits: '3', grade: 'A', marks: '75' },
                    ])
                  }
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add subject</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubjects(DEFAULT_SUBJECTS)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-neutral-300 px-4 text-sm font-medium dark:border-neutral-700"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>

              {sgpaCalc.errors.length > 0 && (
                <div role="alert" className="rounded-xl border border-neutral-950 bg-neutral-50 p-3 text-xs space-y-1 dark:border-white dark:bg-neutral-900">
                  {sgpaCalc.errors.map((err) => (
                    <p key={err}>{err}</p>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 flex flex-col justify-between gap-5 dark:border-neutral-800 dark:bg-[#121212]">
              <div className="space-y-4">
                <p className="text-xs font-medium text-neutral-500">Estimated SGPA</p>
                <p className="text-5xl font-bold tracking-tight text-neutral-950 dark:text-white">
                  <AnimatedCounter value={sgpaCalc.sgpa} decimals={2} />
                </p>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className="h-full bg-neutral-950 transition-all duration-300 dark:bg-white"
                    style={{ width: `${Math.min(100, sgpaCalc.sgpa * 10)}%` }}
                  />
                </div>
                <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                  Calculated as <span className="font-mono tabular-nums">{sgpaCalc.weightedPoints.toFixed(1)}</span> total grade points divided by{' '}
                  <span className="font-mono tabular-nums">{sgpaCalc.totalCredits.toFixed(1)}</span> credits across{' '}
                  <span className="font-mono tabular-nums">{sgpaCalc.validCount}</span> subjects.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyResult(
                    `SGPA: ${sgpaCalc.sgpa.toFixed(2)} (${sgpaCalc.weightedPoints.toFixed(1)} pts / ${sgpaCalc.totalCredits.toFixed(1)} credits)`
                  )
                }
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-medium hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0A0A0A] dark:hover:border-white"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy result</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB B: CGPA CALCULATOR */}
        {activeTab === 'cgpa' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-2xl border border-neutral-200 bg-white p-6 space-y-5 dark:border-neutral-800 dark:bg-[#121212]">
              <div>
                <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                  CGPA Calculator (Semester-wise)
                </h2>
                <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                  Enter up to 10 semesters. Leave credits blank if you want equal weight for all semesters.
                </p>
              </div>

              <div className="space-y-2.5">
                {semesters.map((sem, idx) => (
                  <div key={sem.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      aria-label={`Semester ${idx + 1} label`}
                      value={sem.label}
                      onChange={(e) =>
                        setSemesters((prev) =>
                          prev.map((x) => (x.id === sem.id ? { ...x, label: e.target.value } : x))
                        )
                      }
                      className="col-span-4 min-h-[44px] rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step="0.01"
                      aria-label={`Semester ${idx + 1} SGPA`}
                      placeholder="SGPA"
                      value={sem.sgpa}
                      onChange={(e) =>
                        setSemesters((prev) =>
                          prev.map((x) => (x.id === sem.id ? { ...x, sgpa: e.target.value } : x))
                        )
                      }
                      className="col-span-4 min-h-[44px] rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                    />
                    <input
                      type="number"
                      min={1}
                      max={60}
                      aria-label={`Semester ${idx + 1} credits`}
                      placeholder="Credits (opt)"
                      value={sem.credits}
                      onChange={(e) =>
                        setSemesters((prev) =>
                          prev.map((x) => (x.id === sem.id ? { ...x, credits: e.target.value } : x))
                        )
                      }
                      className="col-span-3 min-h-[44px] rounded-xl border border-neutral-300 bg-white px-2.5 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${sem.label}`}
                      disabled={semesters.length <= 1}
                      onClick={() => setSemesters((prev) => prev.filter((x) => x.id !== sem.id))}
                      className="col-span-1 flex min-h-[44px] items-center justify-center rounded-xl border border-neutral-200 disabled:opacity-30 dark:border-neutral-700"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={semesters.length >= 10}
                  onClick={() =>
                    setSemesters((prev) => [
                      ...prev,
                      { id: `sem-${Date.now()}`, label: `Sem ${prev.length + 1}`, sgpa: '', credits: '' },
                    ])
                  }
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-neutral-950"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add semester ({semesters.length}/10)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSemesters(DEFAULT_SEMESTERS)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-neutral-300 px-4 text-sm font-medium dark:border-neutral-700"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>

              {cgpaCalc.errors.length > 0 && (
                <div role="alert" className="rounded-xl border border-neutral-950 bg-neutral-50 p-3 text-xs space-y-1 dark:border-white dark:bg-neutral-900">
                  {cgpaCalc.errors.map((err) => (
                    <p key={err}>{err}</p>
                  ))}
                </div>
              )}

              {/* Inline SVG SGPA Trend Chart */}
              {trendChart && (
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#0A0A0A]">
                  <p className="mb-2 text-xs font-medium text-neutral-500">SGPA Trend</p>
                  <svg
                    viewBox={`0 0 ${trendChart.width} ${trendChart.height}`}
                    className="h-40 w-full"
                    role="img"
                    aria-label="SGPA trend line chart across semesters"
                  >
                    {[0, 5, 10].map((tick) => {
                      const y = trendChart.padY + (1 - tick / 10) * trendChart.usableH;
                      return (
                        <g key={tick}>
                          <line
                            x1={trendChart.padX}
                            y1={y}
                            x2={trendChart.width - trendChart.padX}
                            y2={y}
                            className="stroke-neutral-200 dark:stroke-neutral-800"
                            strokeWidth="1"
                          />
                          <text
                            x={6}
                            y={y + 4}
                            fontSize="10"
                            className="fill-neutral-400 font-mono"
                          >
                            {tick}
                          </text>
                        </g>
                      );
                    })}
                    <path
                      d={trendChart.pathD}
                      fill="none"
                      strokeWidth="2.5"
                      className="stroke-neutral-950 dark:stroke-white"
                    />
                    {trendChart.coords.map((c, idx) => (
                      <g key={idx}>
                        <circle
                          cx={c.x}
                          cy={c.y}
                          r="4"
                          className="fill-neutral-950 dark:fill-white"
                        />
                        <text
                          x={c.x}
                          y={c.y - 8}
                          textAnchor="middle"
                          fontSize="10"
                          className="fill-neutral-800 font-mono dark:fill-neutral-200"
                        >
                          {c.sgpa.toFixed(1)}
                        </text>
                        <text
                          x={c.x}
                          y={trendChart.height - 4}
                          textAnchor="middle"
                          fontSize="9"
                          className="fill-neutral-500"
                        >
                          {c.label}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 flex flex-col justify-between gap-5 dark:border-neutral-800 dark:bg-[#121212]">
              <div className="space-y-4">
                <p className="text-xs font-medium text-neutral-500">Estimated CGPA</p>
                <p className="text-5xl font-bold tracking-tight text-neutral-950 dark:text-white">
                  <AnimatedCounter value={cgpaCalc.cgpa} decimals={2} />
                </p>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className="h-full bg-neutral-950 transition-all duration-300 dark:bg-white"
                    style={{ width: `${Math.min(100, cgpaCalc.cgpa * 10)}%` }}
                  />
                </div>
                <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                  {cgpaCalc.equalWeightUsed
                    ? `Equal-weight average of ${cgpaCalc.validSemesters.length} semesters (some credit values were left blank).`
                    : `Credit-weighted average: ${cgpaCalc.weightedPoints.toFixed(1)} total points divided by ${cgpaCalc.totalCredits} credits.`}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  copyResult(
                    `CGPA: ${cgpaCalc.cgpa.toFixed(2)} across ${cgpaCalc.validSemesters.length} semesters`
                  )
                }
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-medium hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0A0A0A] dark:hover:border-white"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy result</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB C: TARGET CGPA PLANNER */}
        {activeTab === 'target' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-2xl border border-neutral-200 bg-white p-6 space-y-5 dark:border-neutral-800 dark:bg-[#121212]">
              <div>
                <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                  Target CGPA Planner
                </h2>
                <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                  Uses the semesters you entered in the CGPA tab ({cgpaCalc.validSemesters.length} completed) to plan your target.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label htmlFor="target-total-sem" className="block text-xs font-medium">
                    Total semesters
                  </label>
                  <input
                    id="target-total-sem"
                    type="number"
                    min={1}
                    max={12}
                    value={totalSemesters}
                    onChange={(e) => setTotalSemesters(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="target-cgpa-val" className="block text-xs font-medium">
                    Target CGPA
                  </label>
                  <input
                    id="target-cgpa-val"
                    type="number"
                    min={0}
                    max={10}
                    step="0.05"
                    value={targetCgpa}
                    onChange={(e) => setTargetCgpa(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="target-rem-credits" className="block text-xs font-medium">
                    Credits per remaining sem
                  </label>
                  <input
                    id="target-rem-credits"
                    type="number"
                    min={1}
                    max={60}
                    placeholder={`Avg: ${avgCreditsCompleted}`}
                    value={creditsPerRemaining}
                    onChange={(e) => setCreditsPerRemaining(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
              </div>

              {/* What-if slider */}
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-3 dark:border-neutral-800 dark:bg-[#0A0A0A]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="what-if-slider" className="text-sm font-medium text-neutral-950 dark:text-white">
                    What-if slider: next semester SGPA
                  </label>
                  <span className="font-mono text-sm font-bold tabular-nums">
                    {whatIfNextSgpa.toFixed(2)}
                  </span>
                </div>
                <input
                  id="what-if-slider"
                  type="range"
                  min={0}
                  max={10}
                  step="0.05"
                  value={whatIfNextSgpa}
                  onChange={(e) => setWhatIfNextSgpa(Number(e.target.value))}
                  className="w-full accent-neutral-950 dark:accent-white"
                />
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  If you score <strong className="font-mono">{whatIfNextSgpa.toFixed(2)}</strong> next semester (and hold the required average after), your projected final CGPA is{' '}
                  <strong className="font-mono text-neutral-950 dark:text-white">
                    {whatIfFinalCgpa.toFixed(2)}
                  </strong>.
                </p>
              </div>

              {/* Per-semester suggestion table */}
              {targetCalc.remainingSemesters > 0 && targetCalc.status !== 'invalid' && (
                <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-500 dark:border-neutral-800 dark:bg-[#0A0A0A]">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Remaining Semester</th>
                        <th className="px-4 py-2.5 font-medium">Credits</th>
                        <th className="px-4 py-2.5 font-medium">Suggested SGPA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {Array.from({ length: targetCalc.remainingSemesters }).map((_, idx) => {
                        const semNum = cgpaCalc.validSemesters.length + idx + 1;
                        const suggested =
                          targetCalc.status === 'secured'
                            ? '0.00 (secured)'
                            : targetCalc.status === 'unreachable'
                              ? '10.00 (max)'
                              : idx === 0
                                ? `${whatIfNextSgpa.toFixed(2)} (what-if)`
                                : `${targetCalc.requiredSgpa.toFixed(2)}`;
                        return (
                          <tr key={semNum}>
                            <td className="px-4 py-2.5 font-medium">Semester {semNum}</td>
                            <td className="px-4 py-2.5 font-mono tabular-nums">{effectiveRemainingCreditsPerSem}</td>
                            <td className="px-4 py-2.5 font-mono tabular-nums">{suggested}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('cgpa')}
                className="text-xs font-medium underline text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
              >
                Edit completed semesters in the CGPA tab
              </button>
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 flex flex-col justify-between gap-5 dark:border-neutral-800 dark:bg-[#121212]">
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0 -rotate-90" aria-hidden="true">
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      strokeWidth="8"
                      className="stroke-neutral-200 dark:stroke-neutral-800"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      strokeWidth="8"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringCircumference * (1 - ringProgress)}
                      strokeLinecap="round"
                      className="stroke-neutral-950 transition-all duration-500 dark:stroke-white"
                    />
                  </svg>
                  <div>
                    <p className="text-xs text-neutral-500">Required avg SGPA</p>
                    <p className="text-4xl font-bold text-neutral-950 dark:text-white">
                      {targetCalc.status === 'invalid'
                        ? '—'
                        : targetCalc.status === 'secured'
                          ? '0.00'
                          : <AnimatedCounter value={targetCalc.requiredSgpa} decimals={2} />}
                    </p>
                  </div>
                </div>

                {targetCalc.status === 'unreachable' && (
                  <p className="rounded-xl border border-neutral-950 bg-white p-3 text-sm font-medium text-neutral-950 dark:border-white dark:bg-[#0A0A0A] dark:text-white">
                    Target {targetCgpa} is <strong>not reachable</strong>. Even with 10.00 SGPA in every remaining semester, the highest CGPA possible is{' '}
                    <span className="font-mono tabular-nums">{targetCalc.maxPossibleCgpa.toFixed(2)}</span>.
                  </p>
                )}

                {targetCalc.status === 'secured' && (
                  <p className="rounded-xl border border-neutral-950 bg-white p-3 text-sm font-medium text-neutral-950 dark:border-white dark:bg-[#0A0A0A] dark:text-white">
                    Target {targetCgpa} is <strong>already secured</strong> based on your earned grade points.
                  </p>
                )}

                {targetCalc.status === 'reachable' && (
                  <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                    Formula: ({targetCgpa} × {targetCalc.totalCredits} − {targetCalc.earnedPoints.toFixed(1)}) ÷ {targetCalc.remainingCredits} ={' '}
                    <strong className="font-mono tabular-nums">{targetCalc.requiredSgpa.toFixed(2)}</strong> avg SGPA across {targetCalc.remainingSemesters} remaining semesters.
                  </p>
                )}

                {targetCalc.status === 'invalid' && (
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">
                    Make sure total semesters is greater than your completed semesters ({cgpaCalc.validSemesters.length}).
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  copyResult(
                    `Target CGPA ${targetCgpa}: current ${targetCalc.currentCgpa.toFixed(2)}, required avg SGPA ${targetCalc.requiredSgpa.toFixed(2)} (${targetCalc.status}).`
                  )
                }
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-medium hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0A0A0A] dark:hover:border-white"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy result</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB D: CGPA TO PERCENTAGE */}
        {activeTab === 'percentage' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#121212]">
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                CGPA to Percentage Converter
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="pct-cgpa" className="block text-xs font-medium">
                    CGPA (0–10)
                  </label>
                  <input
                    id="pct-cgpa"
                    type="number"
                    min={0}
                    max={10}
                    step="0.01"
                    value={pctCgpa}
                    onChange={(e) => setPctCgpa(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pct-mult" className="block text-xs font-medium">
                    Multiplier (default 9.5)
                  </label>
                  <input
                    id="pct-mult"
                    type="number"
                    min={1}
                    max={20}
                    step="0.1"
                    value={pctMultiplier}
                    onChange={(e) => setPctMultiplier(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
              </div>
              <p className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-300">
                Formulas differ by university. Check your university&apos;s official rule.
              </p>
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 flex flex-col justify-between gap-5 dark:border-neutral-800 dark:bg-[#121212]">
              <div className="space-y-3">
                <p className="text-xs font-medium text-neutral-500">Estimated Percentage</p>
                <p className="text-5xl font-bold tracking-tight text-neutral-950 dark:text-white">
                  {convertedPercent !== null ? (
                    <AnimatedCounter value={convertedPercent} decimals={2} suffix="%" />
                  ) : (
                    '—'
                  )}
                </p>
                {convertedPercent !== null && (
                  <p className="text-sm text-neutral-700 dark:text-neutral-300">
                    {pctCgpa} × {pctMultiplier} = {convertedPercent.toFixed(2)}%
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={convertedPercent === null}
                onClick={() =>
                  convertedPercent !== null &&
                  copyResult(`${pctCgpa} CGPA × ${pctMultiplier} = ${convertedPercent.toFixed(2)}%`)
                }
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-medium hover:border-neutral-950 disabled:opacity-40 dark:border-neutral-700 dark:bg-[#0A0A0A] dark:hover:border-white"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy result</span>
              </button>
            </div>
          </div>
        )}

        {/* Practical Tools Tabs */}
        {(activeTab === 'attendance' ||
          activeTab === 'study' ||
          activeTab === 'grade-converter' ||
          activeTab === 'unit-age-date' ||
          activeTab === 'word-counter' ||
          activeTab === 'checklist') && (
          <PracticalToolsTabs
            tab={activeTab}
            gradeScale={gradeScale}
            onToast={onToast}
            attendanceAttended={attendanceAttended}
            setAttendanceAttended={setAttendanceAttended}
            attendanceTotal={attendanceTotal}
            setAttendanceTotal={setAttendanceTotal}
            attendanceTarget={attendanceTarget}
            setAttendanceTarget={setAttendanceTarget}
            exams={exams}
            setExams={setExams}
            studyTasks={studyTasks}
            setStudyTasks={setStudyTasks}
            checklistItems={checklistItems}
            setChecklistItems={setChecklistItems}
          />
        )}
      </div>
    </div>
  );
}
