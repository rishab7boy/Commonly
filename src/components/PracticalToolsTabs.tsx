import { useMemo, useState } from 'react';
import { Check, Copy, Plus, Trash2 } from 'lucide-react';
import { AnimatedCounter } from './AnimatedCounter';
import {
  analyzeTextStats,
  calculateAttendance,
  marksToGrade,
  type GradeScaleEntry,
} from '../utils/calculatorMath';

interface PracticalProps {
  tab: 'attendance' | 'study' | 'grade-converter' | 'unit-age-date' | 'word-counter' | 'checklist';
  gradeScale: GradeScaleEntry[];
  onToast: (text: string, variant?: 'success' | 'error' | 'info') => void;
  // Attendance state lifted optionally or managed here
  attendanceAttended: string;
  setAttendanceAttended: (v: string) => void;
  attendanceTotal: string;
  setAttendanceTotal: (v: string) => void;
  attendanceTarget: string;
  setAttendanceTarget: (v: string) => void;
  // Exams & study tasks
  exams: Array<{ id: string; subject: string; date: string }>;
  setExams: (v: Array<{ id: string; subject: string; date: string }>) => void;
  studyTasks: Array<{ id: string; title: string; done: boolean }>;
  setStudyTasks: (v: Array<{ id: string; title: string; done: boolean }>) => void;
  // Checklist
  checklistItems: Array<{ id: string; category: string; label: string; done: boolean }>;
  setChecklistItems: (v: Array<{ id: string; category: string; label: string; done: boolean }>) => void;
}

export function PracticalToolsTabs({
  tab,
  gradeScale,
  onToast,
  attendanceAttended,
  setAttendanceAttended,
  attendanceTotal,
  setAttendanceTotal,
  attendanceTarget,
  setAttendanceTarget,
  exams,
  setExams,
  studyTasks,
  setStudyTasks,
  checklistItems,
  setChecklistItems,
}: PracticalProps) {
  // Grade converter
  const [gcMode, setGcMode] = useState<'percentage' | 'gpa'>('percentage');
  const [gcInput, setGcInput] = useState('82');
  const [gcMultiplier, setGcMultiplier] = useState('9.5');

  // Study planner form inputs
  const [newExamName, setNewExamName] = useState('');
  const [newExamDate, setNewExamDate] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');

  // Unit, Age, Date
  const [utilSubTab, setUtilSubTab] = useState<'unit' | 'age' | 'date'>('unit');
  const [unitType, setUnitType] = useState<'length' | 'weight' | 'temp' | 'data'>('length');
  const [unitValue, setUnitValue] = useState('1');
  const [unitFrom, setUnitFrom] = useState('km');
  const [unitTo, setUnitTo] = useState('mi');
  const [dobInput, setDobInput] = useState('2005-01-15');
  const [dateStart, setDateStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [dateEnd, setDateEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });

  // Word counter
  const [wordText, setWordText] = useState('');

  // Checklist
  const [newChecklistLabel, setNewChecklistLabel] = useState('');
  const [checklistCategory, setChecklistCategory] = useState('Scholarship');

  const copyText = async (text: string, label = 'Copied to clipboard') => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(label, 'success');
    } catch {
      onToast('Could not copy automatically. Select the text and press Ctrl+C.', 'error');
    }
  };

  // --- Attendance calculation ---
  const attResult = useMemo(() => {
    return calculateAttendance(
      Number(attendanceAttended),
      Number(attendanceTotal),
      Number(attendanceTarget)
    );
  }, [attendanceAttended, attendanceTotal, attendanceTarget]);

  // --- Grade converter calculation ---
  const gcResult = useMemo(() => {
    const val = Number(gcInput);
    const mult = Number(gcMultiplier) || 9.5;
    if (!Number.isFinite(val)) return null;
    if (gcMode === 'percentage') {
      if (val < 0 || val > 100) return null;
      const entry = marksToGrade(val, gradeScale);
      const estGpa = Math.min(10, val / mult);
      return { percent: val, gpa: estGpa, entry };
    }
    if (val < 0 || val > 10) return null;
    const estPercent = Math.min(100, val * mult);
    const entry = marksToGrade(estPercent, gradeScale);
    return { percent: estPercent, gpa: val, entry };
  }, [gcInput, gcMode, gcMultiplier, gradeScale]);

  // --- Unit converter calculation ---
  const unitOptions: Record<typeof unitType, string[]> = {
    length: ['m', 'km', 'cm', 'mi', 'ft', 'in'],
    weight: ['kg', 'g', 'lb', 'oz'],
    temp: ['C', 'F', 'K'],
    data: ['B', 'KB', 'MB', 'GB'],
  };

  const convertedUnit = useMemo(() => {
    const v = Number(unitValue);
    if (!Number.isFinite(v)) return null;
    if (unitType === 'length') {
      const toM: Record<string, number> = { m: 1, km: 1000, cm: 0.01, mi: 1609.344, ft: 0.3048, in: 0.0254 };
      const meters = v * (toM[unitFrom] ?? 1);
      return meters / (toM[unitTo] ?? 1);
    }
    if (unitType === 'weight') {
      const toKg: Record<string, number> = { kg: 1, g: 0.001, lb: 0.45359237, oz: 0.0283495231 };
      const kg = v * (toKg[unitFrom] ?? 1);
      return kg / (toKg[unitTo] ?? 1);
    }
    if (unitType === 'data') {
      const toB: Record<string, number> = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 };
      const bytes = v * (toB[unitFrom] ?? 1);
      return bytes / (toB[unitTo] ?? 1);
    }
    // Temperature
    let c = v;
    if (unitFrom === 'F') c = ((v - 32) * 5) / 9;
    else if (unitFrom === 'K') c = v - 273.15;
    if (unitTo === 'C') return c;
    if (unitTo === 'F') return (c * 9) / 5 + 32;
    return c + 273.15;
  }, [unitType, unitValue, unitFrom, unitTo]);

  // --- Age calculation ---
  const ageResult = useMemo(() => {
    if (!dobInput) return null;
    const dob = new Date(`${dobInput}T00:00:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (Number.isNaN(dob.getTime()) || dob > today) return null;
    let years = today.getFullYear() - dob.getFullYear();
    let months = today.getMonth() - dob.getMonth();
    let days = today.getDate() - dob.getDate();
    if (days < 0) {
      months -= 1;
      const prevMonthDays = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    const totalDays = Math.floor((today.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24));
    return { years, months, days, totalDays };
  }, [dobInput]);

  // --- Date diff calculation ---
  const dateDiffResult = useMemo(() => {
    const a = new Date(`${dateStart}T00:00:00`);
    const b = new Date(`${dateEnd}T00:00:00`);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
    const days = Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
    const absDays = Math.abs(days);
    return { days, absDays, weeks: Math.floor(absDays / 7), remDays: absDays % 7 };
  }, [dateStart, dateEnd]);

  const wordStats = useMemo(() => analyzeTextStats(wordText), [wordText]);

  if (tab === 'attendance') {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#121212]">
          <h2 className="text-xl font-bold text-neutral-950 dark:text-white">Attendance Calculator</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Find your current percentage and exactly how many classes you need to attend to reach your target (or can safely skip).
          </p>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="att-attended" className="block text-xs font-medium">
                Classes attended
              </label>
              <input
                id="att-attended"
                type="number"
                min={0}
                value={attendanceAttended}
                onChange={(e) => setAttendanceAttended(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="att-total" className="block text-xs font-medium">
                Total classes held
              </label>
              <input
                id="att-total"
                type="number"
                min={1}
                value={attendanceTotal}
                onChange={(e) => setAttendanceTotal(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="att-target" className="block text-xs font-medium">
                Target (%)
              </label>
              <input
                id="att-target"
                type="number"
                min={1}
                max={99}
                value={attendanceTarget}
                onChange={(e) => setAttendanceTarget(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 flex flex-col justify-between gap-5 dark:border-neutral-800 dark:bg-[#121212]">
          {!attResult ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Enter valid numbers where attended classes are between 0 and total classes, and target is 1–99%.
            </p>
          ) : (
            <>
              <div className="space-y-3">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Current attendance</p>
                <p className="text-4xl font-bold tracking-tight text-neutral-950 dark:text-white">
                  <AnimatedCounter value={attResult.currentPercent} decimals={2} suffix="%" />
                </p>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className="h-full bg-neutral-950 transition-all duration-300 dark:bg-white"
                    style={{ width: `${Math.min(100, attResult.currentPercent)}%` }}
                  />
                </div>
                <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                  {attResult.status === 'below' ? (
                    <>
                      You need to attend the next{' '}
                      <strong className="font-mono tabular-nums">{attResult.classesNeeded}</strong> consecutive classes to reach{' '}
                      {attendanceTarget}%.
                    </>
                  ) : (
                    <>
                      You are above {attendanceTarget}%. You can miss up to{' '}
                      <strong className="font-mono tabular-nums">{attResult.canMiss}</strong> upcoming classes and still stay at or above{' '}
                      {attendanceTarget}%.
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    attResult.status === 'below'
                      ? `Attendance: ${attResult.currentPercent.toFixed(2)}%. Need ${attResult.classesNeeded} consecutive classes to reach ${attendanceTarget}%.`
                      : `Attendance: ${attResult.currentPercent.toFixed(2)}%. Safe to miss up to ${attResult.canMiss} classes while keeping ${attendanceTarget}%.`,
                    'Attendance summary copied'
                  )
                }
                className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0A0A0A] dark:hover:border-white"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy result</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'study') {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return (
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Exam Countdown */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div>
            <h2 className="text-xl font-bold text-neutral-950 dark:text-white">Exam Countdown</h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Add your exam dates to see days remaining.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              aria-label="Exam subject name"
              value={newExamName}
              onChange={(e) => setNewExamName(e.target.value)}
              placeholder="Subject (e.g. Data Structures)"
              className="min-h-[44px] flex-1 rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
            />
            <input
              type="date"
              aria-label="Exam date"
              value={newExamDate}
              onChange={(e) => setNewExamDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
            />
            <button
              type="button"
              onClick={() => {
                if (!newExamName.trim() || !newExamDate) {
                  onToast('Enter both subject name and date.', 'error');
                  return;
                }
                setExams([
                  ...exams,
                  { id: `${Date.now()}`, subject: newExamName.trim(), date: newExamDate },
                ]);
                setNewExamName('');
                setNewExamDate('');
                onToast('Exam added to countdown');
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>

          {exams.length === 0 ? (
            <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
              No exams added yet. Add your first exam above.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-100 border-y border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
              {exams
                .slice()
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((exam) => {
                  const target = new Date(`${exam.date}T00:00:00`);
                  const daysLeft = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                  return (
                    <li key={exam.id} className="flex items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-sm font-semibold text-neutral-950 dark:text-white">{exam.subject}</p>
                        <p className="font-mono text-xs tabular-nums text-neutral-500">{exam.date}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-semibold tabular-nums text-neutral-950 dark:text-white">
                          {daysLeft === 0
                            ? 'Today'
                            : daysLeft > 0
                              ? `${daysLeft}d left`
                              : `${Math.abs(daysLeft)}d ago`}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${exam.subject}`}
                          onClick={() => setExams(exams.filter((x) => x.id !== exam.id))}
                          className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
            </ul>
          )}
        </div>

        {/* Study Planner */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white">Study Planner</h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                Track revision topics and daily goals.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-neutral-500">
              {studyTasks.filter((t) => t.done).length} / {studyTasks.length} done
            </span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Study task"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newTaskTitle.trim()) {
                  setStudyTasks([
                    ...studyTasks,
                    { id: `${Date.now()}`, title: newTaskTitle.trim(), done: false },
                  ]);
                  setNewTaskTitle('');
                }
              }}
              placeholder="Add topic (e.g. Revise Graph Algorithms)"
              className="min-h-[44px] flex-1 rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
            />
            <button
              type="button"
              onClick={() => {
                if (!newTaskTitle.trim()) return;
                setStudyTasks([
                  ...studyTasks,
                  { id: `${Date.now()}`, title: newTaskTitle.trim(), done: false },
                ]);
                setNewTaskTitle('');
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>

          {studyTasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
              No study tasks yet.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-100 border-y border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
              {studyTasks.map((task) => (
                <li key={task.id} className="flex items-center justify-between gap-3 py-2.5">
                  <label className="flex flex-1 cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={task.done}
                      onChange={() =>
                        setStudyTasks(
                          studyTasks.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t))
                        )
                      }
                      className="h-4 w-4 accent-neutral-950 dark:accent-white"
                    />
                    <span className={task.done ? 'line-through text-neutral-400' : 'text-neutral-900 dark:text-neutral-100'}>
                      {task.title}
                    </span>
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove ${task.title}`}
                    onClick={() => setStudyTasks(studyTasks.filter((t) => t.id !== task.id))}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'grade-converter') {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#121212]">
          <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
            GPA / Percentage to Grade Converter
          </h2>
          <div className="flex gap-2">
            {(['percentage', 'gpa'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setGcMode(m);
                  setGcInput(m === 'percentage' ? '82' : '8.5');
                }}
                className={`min-h-[40px] rounded-xl px-4 text-xs font-medium ${
                  gcMode === m
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                    : 'border border-neutral-200 dark:border-neutral-700'
                }`}
              >
                {m === 'percentage' ? 'From Percentage' : 'From GPA (10-pt)'}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="gc-val" className="block text-xs font-medium">
                {gcMode === 'percentage' ? 'Percentage (0–100)' : 'GPA / CGPA (0–10)'}
              </label>
              <input
                id="gc-val"
                type="number"
                step="0.01"
                value={gcInput}
                onChange={(e) => setGcInput(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="gc-mult" className="block text-xs font-medium">
                Multiplier (default 9.5)
              </label>
              <input
                id="gc-mult"
                type="number"
                step="0.1"
                value={gcMultiplier}
                onChange={(e) => setGcMultiplier(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
              />
            </div>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Uses your active grade scale (editable inside the SGPA tab). Formulas differ by university.
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 flex flex-col justify-center gap-3 dark:border-neutral-800 dark:bg-[#121212]">
          {!gcResult ? (
            <p className="text-sm text-neutral-500">Enter a valid value within range.</p>
          ) : (
            <>
              <p className="text-xs font-medium text-neutral-500">Estimated Letter Grade</p>
              <p className="text-5xl font-bold tracking-tight text-neutral-950 dark:text-white">
                {gcResult.entry.grade}
              </p>
              <p className="text-sm text-neutral-700 dark:text-neutral-300">
                Grade Point: <strong className="font-mono tabular-nums">{gcResult.entry.points}</strong> ·{' '}
                {gcMode === 'percentage'
                  ? `Estimated GPA: ${gcResult.gpa.toFixed(2)}`
                  : `Estimated Percentage: ${gcResult.percent.toFixed(2)}%`}
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'unit-age-date') {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-6 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'unit' as const, label: 'Unit Converter' },
            { id: 'age' as const, label: 'Age Calculator' },
            { id: 'date' as const, label: 'Date Difference' },
          ].map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setUtilSubTab(sub.id)}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-medium ${
                utilSubTab === sub.id
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 dark:border-neutral-700'
              }`}
            >
              {sub.label}
            </button>
          ))}
        </div>

        {utilSubTab === 'unit' && (
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <label htmlFor="unit-type" className="block text-xs font-medium">Category</label>
              <select
                id="unit-type"
                value={unitType}
                onChange={(e) => {
                  const next = e.target.value as typeof unitType;
                  setUnitType(next);
                  setUnitFrom(unitOptions[next][0]);
                  setUnitTo(unitOptions[next][1]);
                }}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
              >
                <option value="length">Length</option>
                <option value="weight">Weight</option>
                <option value="temp">Temperature</option>
                <option value="data">Data Size</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="unit-val" className="block text-xs font-medium">Value</label>
              <input
                id="unit-val"
                type="number"
                value={unitValue}
                onChange={(e) => setUnitValue(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-sm tabular-nums dark:border-neutral-700 dark:bg-[#0A0A0A]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="unit-from" className="block text-xs font-medium">From</label>
              <select
                id="unit-from"
                value={unitFrom}
                onChange={(e) => setUnitFrom(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
              >
                {unitOptions[unitType].map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="unit-to" className="block text-xs font-medium">To</label>
              <select
                id="unit-to"
                value={unitTo}
                onChange={(e) => setUnitTo(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
              >
                {unitOptions[unitType].map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-4 rounded-xl border border-neutral-200 bg-neutral-50 p-5 dark:border-neutral-800 dark:bg-[#0A0A0A]">
              <p className="text-xs text-neutral-500">Converted value</p>
              <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-neutral-950 dark:text-white">
                {convertedUnit !== null ? Number(convertedUnit.toFixed(6)).toString() : '—'} {unitTo}
              </p>
            </div>
          </div>
        )}

        {utilSubTab === 'age' && (
          <div className="space-y-4">
            <div className="max-w-xs space-y-1.5">
              <label htmlFor="age-dob" className="block text-xs font-medium">Date of birth</label>
              <input
                id="age-dob"
                type="date"
                value={dobInput}
                onChange={(e) => setDobInput(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
              />
            </div>
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-5 dark:border-neutral-800 dark:bg-[#0A0A0A]">
              {ageResult ? (
                <div className="space-y-1">
                  <p className="text-3xl font-bold text-neutral-950 dark:text-white">
                    {ageResult.years} years, {ageResult.months} months, {ageResult.days} days
                  </p>
                  <p className="font-mono text-xs tabular-nums text-neutral-500">
                    Total days lived: {ageResult.totalDays.toLocaleString()}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-neutral-500">Choose a valid date in the past.</p>
              )}
            </div>
          </div>
        )}

        {utilSubTab === 'date' && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 max-w-md">
              <div className="space-y-1.5">
                <label htmlFor="date-start" className="block text-xs font-medium">Start date</label>
                <input
                  id="date-start"
                  type="date"
                  value={dateStart}
                  onChange={(e) => setDateStart(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="date-end" className="block text-xs font-medium">End date</label>
                <input
                  id="date-end"
                  type="date"
                  value={dateEnd}
                  onChange={(e) => setDateEnd(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
            </div>
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-5 dark:border-neutral-800 dark:bg-[#0A0A0A]">
              {dateDiffResult ? (
                <div className="space-y-1">
                  <p className="font-mono text-3xl font-bold tabular-nums text-neutral-950 dark:text-white">
                    {dateDiffResult.absDays} days
                  </p>
                  <p className="text-xs text-neutral-500">
                    {dateDiffResult.weeks} weeks and {dateDiffResult.remDays} days
                    {dateDiffResult.days < 0 ? ' (end date is earlier than start date)' : ''}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-neutral-500">Enter two valid dates.</p>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (tab === 'word-counter') {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-neutral-950 dark:text-white">Text Word Counter</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Count words, characters, sentences, and reading time locally.
            </p>
          </div>
          {wordText && (
            <button
              type="button"
              onClick={() => setWordText('')}
              className="min-h-[36px] rounded-lg border border-neutral-300 px-3 text-xs font-medium dark:border-neutral-700"
            >
              Clear text
            </button>
          )}
        </div>

        <label htmlFor="word-counter-input" className="sr-only">Text to count</label>
        <textarea
          id="word-counter-input"
          rows={7}
          value={wordText}
          onChange={(e) => setWordText(e.target.value)}
          placeholder="Paste or type your essay, statement of purpose, or application letter..."
          className="w-full rounded-xl border border-neutral-300 bg-white p-4 text-sm leading-relaxed dark:border-neutral-700 dark:bg-[#0A0A0A]"
        />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Words', value: wordStats.words },
            { label: 'Characters', value: wordStats.charsWithSpaces },
            { label: 'No spaces', value: wordStats.charsNoSpaces },
            { label: 'Sentences', value: wordStats.sentences },
            { label: 'Paragraphs', value: wordStats.paragraphs },
            { label: 'Read min', value: wordStats.readingMinutes },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-[#0A0A0A]"
            >
              <p className="text-xs text-neutral-500">{stat.label}</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-neutral-950 dark:text-white">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Document checklist builder
  const completedCount = checklistItems.filter((i) => i.done).length;
  const pct = checklistItems.length ? (completedCount / checklistItems.length) * 100 : 0;

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5 dark:border-neutral-800 dark:bg-[#121212]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
            Document Checklist Builder
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Track documents for scholarships and college admissions. Verify requirements on your official notice.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const summary = checklistItems
              .map((item) => `[${item.done ? 'x' : ' '}] ${item.label} (${item.category})`)
              .join('\n');
            copyText(summary, 'Checklist copied');
          }}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-300 px-3.5 text-xs font-medium hover:border-neutral-950 dark:border-neutral-700 dark:hover:border-white"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Copy checklist</span>
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-neutral-600 dark:text-neutral-400">
          <span>Readiness</span>
          <span className="font-mono tabular-nums">{completedCount} / {checklistItems.length} ready</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
          <div
            className="h-full bg-neutral-950 transition-all duration-300 dark:bg-white"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          aria-label="New document item"
          value={newChecklistLabel}
          onChange={(e) => setNewChecklistLabel(e.target.value)}
          placeholder="Add custom document (e.g. Bonafide Certificate)"
          className="min-h-[44px] flex-1 rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
        />
        <select
          aria-label="Document category"
          value={checklistCategory}
          onChange={(e) => setChecklistCategory(e.target.value)}
          className="min-h-[44px] rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
        >
          <option value="Scholarship">Scholarship</option>
          <option value="Admission">Admission</option>
          <option value="General">General</option>
        </select>
        <button
          type="button"
          onClick={() => {
            if (!newChecklistLabel.trim()) return;
            setChecklistItems([
              ...checklistItems,
              {
                id: `${Date.now()}`,
                category: checklistCategory,
                label: newChecklistLabel.trim(),
                done: false,
              },
            ]);
            setNewChecklistLabel('');
          }}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add</span>
        </button>
      </div>

      <ul className="divide-y divide-neutral-100 border-y border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
        {checklistItems.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 py-3">
            <label className="flex flex-1 cursor-pointer items-center gap-3 text-sm">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                  item.done
                    ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-400 dark:border-neutral-600'
                }`}
              >
                {item.done && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              </span>
              <input
                type="checkbox"
                checked={item.done}
                onChange={() =>
                  setChecklistItems(
                    checklistItems.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x))
                  )
                }
                className="sr-only"
              />
              <span className={item.done ? 'line-through text-neutral-400' : 'text-neutral-950 dark:text-white'}>
                {item.label}
              </span>
              <span className="text-xs text-neutral-400">{item.category}</span>
            </label>
            <button
              type="button"
              aria-label={`Remove ${item.label}`}
              onClick={() => setChecklistItems(checklistItems.filter((x) => x.id !== item.id))}
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
