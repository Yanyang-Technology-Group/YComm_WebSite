import type { UserRole } from './types';

export function isStaff(role?: UserRole | string | null): boolean {
  return role === 'admin' || role === 'owner';
}

export function formatRelativeTime(input: string | Date | null | undefined, nowMs = Date.now()): string {
  if (!input) return '';
  const date = typeof input === 'string' ? new Date(input) : input;
  const time = date.getTime();
  if (Number.isNaN(time)) return '';

  const diffSeconds = Math.floor((nowMs - time) / 1000);
  if (diffSeconds < 0) {
    return formatDateTime(date);
  }
  if (diffSeconds < 60) return '刚刚';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} 分钟前`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} 小时前`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays} 天前`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths} 个月前`;
  return formatDateTime(date, false);
}

export function formatDateTime(input: string | Date | null | undefined, includeTime = true): string {
  if (!input) return '';
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';

  const pad = (value: number) => String(value).padStart(2, '0');
  const datePart = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  if (!includeTime) return datePart;
  return `${datePart} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unitIndex] ?? 'KB'}`;
}

export function getAvatarInitials(name: string | null | undefined): string {
  const clean = (name ?? '').trim();
  if (!clean) return 'Y';
  const chars = Array.from(clean);
  if (chars.length === 1) return (chars[0] ?? 'Y').toUpperCase();
  const first = chars[0] ?? 'Y';
  // For CJK names keep the first character; for Latin names use up to 2 letters.
  if (/[\u4e00-\u9fff]/.test(first)) return first;
  return chars.slice(0, 2).join('').toUpperCase();
}

export function sanitizeHref(raw: string | null | undefined, allowMailto = true): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === 'http:' || protocol === 'https:') return parsed.toString();
    if (allowMailto && protocol === 'mailto:') return trimmed;
    return null;
  } catch {
    return null;
  }
}

export function clampExcerpt(text: string, maxLength = 120): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLength) return collapsed;
  return `${collapsed.slice(0, maxLength).trimEnd()}…`;
}
