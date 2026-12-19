import { describe, expect, it } from 'vitest';
import {
  clampExcerpt,
  formatBytes,
  formatRelativeTime,
  getAvatarInitials,
  isStaff,
  sanitizeHref,
} from './format';

describe('format helpers', () => {
  it('detects staff roles', () => {
    expect(isStaff('owner')).toBe(true);
    expect(isStaff('admin')).toBe(true);
    expect(isStaff('member')).toBe(false);
    expect(isStaff(null)).toBe(false);
  });

  it('formats relative time accurately', () => {
    const base = new Date('2026-12-19T12:00:00Z').getTime();
    expect(formatRelativeTime(new Date(base - 20_000), base)).toBe('刚刚');
    expect(formatRelativeTime(new Date(base - 5 * 60_000), base)).toBe('5 分钟前');
    expect(formatRelativeTime(new Date(base - 3 * 3600_000), base)).toBe('3 小时前');
    expect(formatRelativeTime(new Date(base - 4 * 86400_000), base)).toBe('4 天前');
  });

  it('formats bytes cleanly', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.00 KB');
    expect(formatBytes(15 * 1024 * 1024)).toBe('15.0 MB');
    expect(formatBytes(undefined)).toBe('—');
  });

  it('computes avatar initials', () => {
    expect(getAvatarInitials('晏阳小助手')).toBe('晏');
    expect(getAvatarInitials('alice')).toBe('AL');
    expect(getAvatarInitials('')).toBe('Y');
  });

  it('sanitizes unsafe urls', () => {
    expect(sanitizeHref('https://example.com/a')).toBe('https://example.com/a');
    expect(sanitizeHref('/forum/general')).toBe('/forum/general');
    expect(sanitizeHref('mailto:feedback@yanyn.cn')).toBe('mailto:feedback@yanyn.cn');
    expect(sanitizeHref('//evil.com')).toBeNull();
    expect(sanitizeHref('javascript:alert(1)')).toBeNull();
    expect(sanitizeHref('data:text/html,<script>')).toBeNull();
  });

  it('clamps excerpts', () => {
    expect(clampExcerpt('  hello   world  ', 20)).toBe('hello world');
    expect(clampExcerpt('abcdef', 4)).toBe('abcd…');
  });
});
