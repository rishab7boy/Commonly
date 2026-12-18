import type { FormFieldValidation } from '../types/commonly';

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function sanitizeInput(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

export function validateField(value: string, validation: FormFieldValidation): string | null {
  const trimmed = value.trim();

  if (validation.required && !trimmed) {
    return 'This field is required.';
  }

  if (!trimmed && !validation.required) {
    return null;
  }

  if (validation.minLength && trimmed.length < validation.minLength) {
    return `Please enter at least ${validation.minLength} characters (currently ${trimmed.length}).`;
  }

  if (validation.maxLength && trimmed.length > validation.maxLength) {
    return `Please keep this under ${validation.maxLength} characters.`;
  }

  if (validation.type === 'email') {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(trimmed)) {
      return 'Enter a valid email address (for example, name@example.com).';
    }
  }

  if (validation.pattern && !validation.pattern.test(trimmed)) {
    return validation.patternMessage ?? 'Please check the format of this entry.';
  }

  if (validation.type === 'date') {
    const parsed = new Date(`${trimmed}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) {
      return 'Enter a valid calendar date.';
    }
    if (validation.pastDateOnly) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (parsed >= today) {
        return 'Date of birth must be in the past.';
      }
      if (parsed.getFullYear() < 1900) {
        return 'Please enter a year after 1900.';
      }
    }
  }

  if (validation.type === 'number') {
    const num = Number(trimmed);
    if (Number.isNaN(num)) {
      return 'Enter a valid number.';
    }
    if (validation.min !== undefined && num < validation.min) {
      return `Value must be at least ${validation.min}.`;
    }
    if (validation.max !== undefined && num > validation.max) {
      return `Value must not exceed ${validation.max}.`;
    }
  }

  return null;
}

export function validateFileUpload(
  file: File,
  allowedExtensions: Array<'pdf' | 'jpg' | 'jpeg' | 'png'>
): string | null {
  if (file.size === 0) {
    return `"${file.name}" appears to be empty (0 bytes).`;
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `"${file.name}" is ${sizeMb} MB, which exceeds the 10 MB limit.`;
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const mime = file.type.toLowerCase();

  const expectsPdf = allowedExtensions.includes('pdf');
  const expectsImage =
    allowedExtensions.includes('jpg') ||
    allowedExtensions.includes('jpeg') ||
    allowedExtensions.includes('png');

  const isPdf = mime === 'application/pdf' || ext === 'pdf';
  const isJpg = mime === 'image/jpeg' || ext === 'jpg' || ext === 'jpeg';
  const isPng = mime === 'image/png' || ext === 'png';

  if (expectsPdf && !expectsImage && !isPdf) {
    return `"${file.name}" is not a PDF file. Only PDF files are allowed here.`;
  }

  if (expectsImage && !expectsPdf && !(isJpg || isPng)) {
    return `"${file.name}" is not a JPG or PNG image. Only JPG and PNG files are supported.`;
  }

  if (!(isPdf || isJpg || isPng)) {
    return `"${file.name}" is not supported. Only PDF, JPG, and PNG files up to 10 MB are allowed.`;
  }

  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
