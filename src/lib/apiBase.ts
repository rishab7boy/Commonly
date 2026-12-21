/**
 * Resolves backend API URLs cleanly across both same-origin deployments
 * (AI Studio / unified server) and split deployments (e.g. Vercel frontend + Cloud Run API).
 */
export function getApiUrl(path: string): string {
  const base = (
    (import.meta.env.VITE_API_BASE as string | undefined) ||
    (import.meta.env.VITE_AI_API_BASE as string | undefined) ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');

  if (!base || /^https?:\/\//i.test(path)) {
    return path;
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}
