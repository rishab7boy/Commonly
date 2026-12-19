export interface GradeScaleEntry {
  grade: string;
  points: number;
  minMarks: number;
}

export const DEFAULT_GRADE_SCALE: GradeScaleEntry[] = [
  { grade: 'O', points: 10, minMarks: 90 },
  { grade: 'A+', points: 9, minMarks: 80 },
  { grade: 'A', points: 8, minMarks: 70 },
  { grade: 'B+', points: 7, minMarks: 60 },
  { grade: 'B', points: 6, minMarks: 50 },
  { grade: 'C', points: 5, minMarks: 45 },
  { grade: 'P', points: 4, minMarks: 40 },
  { grade: 'F', points: 0, minMarks: 0 },
];

export interface SubjectRow {
  id: string;
  name: string;
  credits: string;
  grade: string;
  marks: string;
}

export interface SemesterRow {
  id: string;
  label: string;
  sgpa: string;
  credits: string;
}

export function marksToGrade(marks: number, scale: GradeScaleEntry[]): GradeScaleEntry {
  const sorted = [...scale].sort((a, b) => b.minMarks - a.minMarks);
  for (const row of sorted) {
    if (marks >= row.minMarks) return row;
  }
  return sorted[sorted.length - 1] ?? { grade: 'F', points: 0, minMarks: 0 };
}

export function calculateSGPA(
  rows: SubjectRow[],
  mode: 'grade' | 'marks',
  scale: GradeScaleEntry[]
): {
  sgpa: number;
  totalCredits: number;
  weightedPoints: number;
  validCount: number;
  errors: string[];
} {
  const gradeMap = new Map(scale.map((s) => [s.grade, s.points]));
  let totalCredits = 0;
  let weightedPoints = 0;
  let validCount = 0;
  const errors: string[] = [];

  rows.forEach((row, idx) => {
    const label = row.name.trim() || `Subject ${idx + 1}`;
    if (row.credits.trim() === '' && row.marks.trim() === '') return;

    const credits = Number(row.credits);
    if (!Number.isFinite(credits) || credits <= 0 || credits > 40) {
      errors.push(`${label}: enter valid credits between 0.5 and 40.`);
      return;
    }

    let pts = 0;
    if (mode === 'marks') {
      if (row.marks.trim() === '') {
        errors.push(`${label}: enter marks (0–100).`);
        return;
      }
      const m = Number(row.marks);
      if (!Number.isFinite(m) || m < 0 || m > 100) {
        errors.push(`${label}: marks must be between 0 and 100.`);
        return;
      }
      pts = marksToGrade(m, scale).points;
    } else {
      pts = gradeMap.get(row.grade) ?? 0;
    }

    totalCredits += credits;
    weightedPoints += credits * pts;
    validCount += 1;
  });

  const sgpa = totalCredits > 0 ? weightedPoints / totalCredits : 0;
  return { sgpa, totalCredits, weightedPoints, validCount, errors };
}

export function calculateCGPA(semesters: SemesterRow[]): {
  cgpa: number;
  totalCredits: number;
  weightedPoints: number;
  equalWeightUsed: boolean;
  validSemesters: Array<{ label: string; sgpa: number; credits: number }>;
  errors: string[];
} {
  const errors: string[] = [];
  const parsed: Array<{ label: string; sgpa: number; rawCredits: number | null }> = [];

  semesters.forEach((sem, idx) => {
    if (sem.sgpa.trim() === '') return;
    const sgpa = Number(sem.sgpa);
    if (!Number.isFinite(sgpa) || sgpa < 0 || sgpa > 10) {
      errors.push(`${sem.label || `Semester ${idx + 1}`}: SGPA must be between 0 and 10.`);
      return;
    }
    let rawCredits: number | null = null;
    if (sem.credits.trim() !== '') {
      const c = Number(sem.credits);
      if (!Number.isFinite(c) || c <= 0 || c > 60) {
        errors.push(`${sem.label || `Semester ${idx + 1}`}: credits must be between 1 and 60.`);
        return;
      }
      rawCredits = c;
    }
    parsed.push({ label: sem.label || `Sem ${idx + 1}`, sgpa, rawCredits });
  });

  const equalWeightUsed = parsed.length > 0 && parsed.some((s) => s.rawCredits === null);
  const validSemesters = parsed.map((s) => ({
    label: s.label,
    sgpa: s.sgpa,
    credits: equalWeightUsed ? 1 : (s.rawCredits ?? 1),
  }));

  const totalCredits = validSemesters.reduce((sum, s) => sum + s.credits, 0);
  const weightedPoints = validSemesters.reduce((sum, s) => sum + s.sgpa * s.credits, 0);
  const cgpa = totalCredits > 0 ? weightedPoints / totalCredits : 0;

  return { cgpa, totalCredits, weightedPoints, equalWeightUsed, validSemesters, errors };
}

export function calculateTargetCGPA(params: {
  totalSemesters: number;
  completed: Array<{ sgpa: number; credits: number }>;
  targetCgpa: number;
  creditsPerRemaining: number;
}): {
  currentCgpa: number;
  earnedPoints: number;
  completedCredits: number;
  remainingSemesters: number;
  remainingCredits: number;
  totalCredits: number;
  requiredSgpa: number;
  maxPossibleCgpa: number;
  status: 'reachable' | 'unreachable' | 'secured' | 'invalid';
} {
  const { totalSemesters, completed, targetCgpa, creditsPerRemaining } = params;
  const completedCount = completed.length;
  const remainingSemesters = Math.max(0, totalSemesters - completedCount);
  const completedCredits = completed.reduce((s, x) => s + x.credits, 0);
  const earnedPoints = completed.reduce((s, x) => s + x.sgpa * x.credits, 0);
  const currentCgpa = completedCredits > 0 ? earnedPoints / completedCredits : 0;

  if (
    totalSemesters < 1 ||
    totalSemesters > 12 ||
    remainingSemesters === 0 ||
    creditsPerRemaining <= 0 ||
    targetCgpa < 0 ||
    targetCgpa > 10
  ) {
    return {
      currentCgpa,
      earnedPoints,
      completedCredits,
      remainingSemesters,
      remainingCredits: 0,
      totalCredits: completedCredits,
      requiredSgpa: 0,
      maxPossibleCgpa: currentCgpa,
      status: 'invalid',
    };
  }

  const remainingCredits = remainingSemesters * creditsPerRemaining;
  const totalCredits = completedCredits + remainingCredits;
  const requiredSgpa = (targetCgpa * totalCredits - earnedPoints) / remainingCredits;
  const maxPossibleCgpa = (earnedPoints + 10 * remainingCredits) / totalCredits;

  let status: 'reachable' | 'unreachable' | 'secured' = 'reachable';
  if (requiredSgpa > 10) status = 'unreachable';
  else if (requiredSgpa <= 0) status = 'secured';

  return {
    currentCgpa,
    earnedPoints,
    completedCredits,
    remainingSemesters,
    remainingCredits,
    totalCredits,
    requiredSgpa,
    maxPossibleCgpa,
    status,
  };
}

export function calculateAttendance(attended: number, total: number, targetPercent: number) {
  if (total <= 0 || attended < 0 || attended > total || targetPercent <= 0 || targetPercent >= 100) {
    return null;
  }
  const currentPercent = (attended / total) * 100;
  const t = targetPercent / 100;

  if (currentPercent < targetPercent) {
    // Solve (attended + x) / (total + x) >= t  => x >= (t * total - attended) / (1 - t)
    const needed = Math.ceil((t * total - attended) / (1 - t));
    return { currentPercent, status: 'below' as const, classesNeeded: Math.max(0, needed), canMiss: 0 };
  } else {
    // Solve attended / (total + y) >= t => y <= (attended / t) - total
    const canMiss = Math.floor(attended / t - total);
    return { currentPercent, status: 'above' as const, classesNeeded: 0, canMiss: Math.max(0, canMiss) };
  }
}

export function analyzeTextStats(text: string) {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const charsWithSpaces = text.length;
  const charsNoSpaces = text.replace(/\s+/g, '').length;
  const sentences = trimmed ? trimmed.split(/[.!?]+/).filter((s) => s.trim().length > 0).length : 0;
  const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length : 0;
  const readingMinutes = words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0;
  return { words, charsWithSpaces, charsNoSpaces, sentences, paragraphs, readingMinutes };
}
