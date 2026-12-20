export const AVATAR_COLORS: Array<{ hex: string; name: string }> = [
  { hex: '#E11D48', name: 'Crimson' },
  { hex: '#1D4ED8', name: 'Cobalt' },
  { hex: '#0F172A', name: 'Ink' },
  { hex: '#059669', name: 'Emerald' },
  { hex: '#D97706', name: 'Amber' },
  { hex: '#7C3AED', name: 'Violet' },
  { hex: '#0891B2', name: 'Cyan' },
  { hex: '#BE123C', name: 'Ruby' },
];

export const ROLE_SUGGESTIONS = [
  'Founder',
  'Developer',
  'Designer',
  'Student',
  'Product Manager',
  'Operations',
  'Analyst',
  'Team Lead',
];

export function getInitials(displayName?: string | null, username?: string | null, email?: string | null): string {
  const source = (displayName || '').trim() || (username || '').trim() || (email || '').split('@')[0] || 'C';
  const parts = source.replace(/^@+/, '').split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function suggestUsername(displayName?: string | null, email?: string | null): string {
  const base = ((displayName || '').trim() || (email || '').split('@')[0] || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
    .slice(0, 20);
  if (base.length >= 3) return base;
  return `${base || 'user'}_01`;
}

interface UserAvatarProps {
  displayName?: string | null;
  username?: string | null;
  email?: string | null;
  color?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px] rounded-md border',
  sm: 'h-8 w-8 text-xs rounded-lg border',
  md: 'h-10 w-10 text-sm rounded-xl border-2',
  lg: 'h-16 w-16 text-xl rounded-2xl border-2',
  xl: 'h-20 w-20 text-2xl rounded-2xl border-2',
};

export function UserAvatar({
  displayName,
  username,
  email,
  color = '#E11D48',
  size = 'md',
}: UserAvatarProps) {
  const initials = getInitials(displayName, username, email);
  const safeColor = color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#E11D48';

  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: safeColor }}
      className={`inline-flex shrink-0 items-center justify-center font-extrabold tracking-tight text-white border-neutral-950 select-none dark:border-white/80 ${SIZE_CLASSES[size]}`}
    >
      {initials}
    </span>
  );
}
