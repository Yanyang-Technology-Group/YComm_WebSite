'use client';

import { Avatar, Chip } from '@heroui/react';
import { ROLE_META } from '../lib/constants';
import { getAvatarInitials } from '../lib/format';
import type { BadgeItem, UserRole } from '../lib/types';

interface UserAvatarProps {
  name: string;
  avatarPath?: string | null;
  role?: UserRole | string | null;
  size?: 'sm' | 'md' | 'lg';
}

export function UserAvatar({ name, avatarPath, role, size = 'sm' }: UserAvatarProps) {
  const color = role === 'owner' ? 'accent' : role === 'admin' ? 'success' : 'default';
  const initials = getAvatarInitials(name);

  return (
    <Avatar size={size} color={color}>
      {avatarPath ? <Avatar.Image src={avatarPath} alt={name} /> : null}
      <Avatar.Fallback>{initials}</Avatar.Fallback>
    </Avatar>
  );
}

interface UserBadgeChipsProps {
  role?: UserRole | string | null;
  level?: number | null;
  badges?: BadgeItem[];
  showMemberRole?: boolean;
}

export function UserBadgeChips({
  role,
  level,
  badges = [],
  showMemberRole = false,
}: UserBadgeChipsProps) {
  const normalizedRole: UserRole =
    role === 'owner' || role === 'admin' || role === 'member' ? role : 'member';
  const showRole = showMemberRole || normalizedRole === 'owner' || normalizedRole === 'admin';
  const roleInfo = ROLE_META[normalizedRole];

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {showRole ? (
        <Chip size="sm" variant="soft" color={roleInfo.color}>
          {roleInfo.label}
        </Chip>
      ) : null}
      {typeof level === 'number' ? (
        <Chip size="sm" variant="tertiary" className="tabular-nums">
          Lv.{level}
        </Chip>
      ) : null}
      {badges.map((badge) => (
        <Chip
          key={badge.id}
          size="sm"
          variant="primary"
          style={{
            backgroundImage: `linear-gradient(135deg, ${badge.colorFrom}, ${badge.colorTo})`,
            color: '#ffffff',
          }}
        >
          {badge.name}
        </Chip>
      ))}
    </span>
  );
}
