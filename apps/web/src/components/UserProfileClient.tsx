'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Chip, Spinner, toast } from '@heroui/react';
import { Lock, Settings, User as UserIcon, UserCheck, UserPlus, Users } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../lib/api-client';
import { LEVEL_NAMES } from '../lib/constants';
import { formatDateTime } from '../lib/format';
import type { FollowedUserItem, UserProfileView } from '../lib/types';
import { useApp } from './AppProviders';
import { MarkdownContent } from './MarkdownContent';
import { SectionDrawerLayout, type DrawerSectionItem } from './SectionDrawerLayout';
import { UserAvatar, UserBadgeChips } from './UserIdentity';

export function UserProfileClient({ initialProfile }: { initialProfile: UserProfileView }) {
  const { auth } = useApp();
  const [profile, setProfile] = useState(initialProfile);
  const [tab, setTab] = useState<'homepage' | 'following' | 'followers'>('homepage');
  const [followBusy, setFollowBusy] = useState(false);

  const [followingItems, setFollowingItems] = useState<FollowedUserItem[] | null>(null);
  const [followingError, setFollowingError] = useState<string | null>(null);
  const [followersItems, setFollowersItems] = useState<FollowedUserItem[] | null>(null);
  const [followersError, setFollowersError] = useState<string | null>(null);
  const [loadingTab, setLoadingTab] = useState(false);

  const loadList = async (kind: 'following' | 'followers') => {
    setLoadingTab(true);
    try {
      const res = await apiFetch<{ items: FollowedUserItem[] }>(
        `/api/users/${encodeURIComponent(profile.username)}/${kind}`,
      );
      if (kind === 'following') {
        setFollowingItems(res.items ?? []);
        setFollowingError(null);
      } else {
        setFollowersItems(res.items ?? []);
        setFollowersError(null);
      }
    } catch (error) {
      const message = getErrorMessage(error, '对方设置了隐私限制，暂不可见');
      if (kind === 'following') setFollowingError(message);
      else setFollowersError(message);
    } finally {
      setLoadingTab(false);
    }
  };

  const handleTabChange = (next: 'homepage' | 'following' | 'followers') => {
    setTab(next);
    if (next === 'following' && followingItems === null && !followingError) {
      void loadList('following');
    } else if (next === 'followers' && followersItems === null && !followersError) {
      void loadList('followers');
    }
  };

  const handleToggleFollow = async () => {
    if (!auth) {
      toast.info('登录后即可关注该用户');
      return;
    }
    setFollowBusy(true);
    try {
      const action = profile.viewerFollowsTarget ? 'unfollow' : 'follow';
      await apiFetch(`/api/users/${encodeURIComponent(profile.username)}/${action}`, {
        method: 'POST',
      });
      const nextFollow = action === 'follow';
      setProfile((prev) => ({
        ...prev,
        viewerFollowsTarget: nextFollow,
        followerCount: Math.max(0, prev.followerCount + (nextFollow ? 1 : -1)),
      }));
      toast.success(nextFollow ? '已关注' : '已取消关注');
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setFollowBusy(false);
    }
  };

  const mutual = profile.viewerFollowsTarget && profile.targetFollowsViewer;

  const drawerItems: DrawerSectionItem[] = [
    { id: 'homepage', label: '个人主页', icon: <UserIcon className="size-4" /> },
    {
      id: 'following',
      label: '关注',
      icon: <UserCheck className="size-4" />,
      count: profile.followingCount,
    },
    {
      id: 'followers',
      label: '粉丝',
      icon: <Users className="size-4" />,
      count: profile.followerCount,
    },
  ];

  const drawerLinks = profile.isSelf
    ? [{ href: '/dashboard', label: '编辑资料', icon: <Settings className="size-4" /> }]
    : undefined;

  const topHeader = (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-5 border-b border-separator pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <UserAvatar
            name={profile.displayName}
            avatarPath={profile.avatarPath}
            role={profile.role}
            size="lg"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-2xl font-semibold tracking-tight">{profile.displayName}</span>
              <UserBadgeChips
                role={profile.role}
                level={profile.level}
                badges={profile.badges}
                showMemberRole
              />
              {mutual ? (
                <Chip size="sm" variant="soft" color="success">
                  互相关注
                </Chip>
              ) : null}
            </div>
            <p className="mt-0.5 text-sm text-muted">
              @{profile.username} · {LEVEL_NAMES[profile.level] ?? `Lv.${profile.level}`} · 加入于{' '}
              {formatDateTime(profile.createdAt, false)}
            </p>
            {profile.bio ? (
              <p className="mt-2.5 text-sm leading-relaxed text-foreground">{profile.bio}</p>
            ) : null}
          </div>
        </div>

        {!profile.isSelf ? (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              variant={profile.viewerFollowsTarget ? 'secondary' : 'primary'}
              isDisabled={followBusy}
              onPress={() => void handleToggleFollow()}
            >
              {profile.viewerFollowsTarget ? (
                <>
                  <UserCheck className="size-4" />
                  {mutual ? '互相关注' : '已关注'}
                </>
              ) : (
                <>
                  <UserPlus className="size-4" />
                  关注
                </>
              )}
            </Button>
          </div>
        ) : null}
      </header>

      <dl className="grid grid-cols-4 gap-4 border-b border-separator pb-5 text-center sm:text-left">
        <div>
          <dt className="text-xs text-muted">发帖</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums">{profile.postCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">获赞</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums">{profile.likeReceivedCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">关注</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums">{profile.followingCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">粉丝</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums">{profile.followerCount}</dd>
        </div>
      </dl>
    </div>
  );

  return (
    <SectionDrawerLayout
      title={profile.displayName}
      activeId={tab}
      items={drawerItems}
      links={drawerLinks}
      onSelect={(next) => handleTabChange(next as typeof tab)}
      topHeader={topHeader}
    >
      {tab === 'homepage' ? (
        !profile.homepageVisible ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted">
            <Lock className="size-4" />
            <span>该用户设置了个人主页可见度限制，当前暂不可见。</span>
          </div>
        ) : profile.homepageMd.trim() ? (
          <MarkdownContent content={profile.homepageMd} />
        ) : (
          <p className="py-8 text-sm text-muted">暂无主页介绍。</p>
        )
      ) : null}

      {tab === 'following' ? (
        <div>
          {loadingTab ? (
            <div className="flex justify-center py-8"><Spinner size="sm" /></div>
          ) : followingError || !profile.followingListVisible ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted">
              <Lock className="size-4" />
              <span>{followingError || '该用户设置了关注列表隐私限制，暂不可见。'}</span>
            </div>
          ) : (followingItems?.length ?? 0) === 0 ? (
            <p className="py-8 text-sm text-muted">暂未关注任何人</p>
          ) : (
            <div className="divide-y divide-separator border-b border-separator">
              {followingItems?.map((item) => (
                <Link
                  key={item.id}
                  href={`/users/${encodeURIComponent(item.username)}`}
                  className="flex items-center justify-between gap-3 py-3.5 transition-colors hover:bg-surface-secondary/40 -mx-2 px-2 rounded-lg"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      name={item.displayName}
                      avatarPath={item.avatarPath}
                      role={item.role}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.displayName}
                      </p>
                      <p className="truncate text-xs text-muted">
                        @{item.username}{item.bio ? ` · ${item.bio}` : ''}
                      </p>
                    </div>
                  </div>
                  <UserBadgeChips role={item.role} level={item.level} />
                </Link>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'followers' ? (
        <div>
          {loadingTab ? (
            <div className="flex justify-center py-8"><Spinner size="sm" /></div>
          ) : followersError || !profile.followersListVisible ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted">
              <Lock className="size-4" />
              <span>{followersError || '该用户设置了粉丝列表隐私限制，暂不可见。'}</span>
            </div>
          ) : (followersItems?.length ?? 0) === 0 ? (
            <p className="py-8 text-sm text-muted">暂无粉丝</p>
          ) : (
            <div className="divide-y divide-separator border-b border-separator">
              {followersItems?.map((item) => (
                <Link
                  key={item.id}
                  href={`/users/${encodeURIComponent(item.username)}`}
                  className="flex items-center justify-between gap-3 py-3.5 transition-colors hover:bg-surface-secondary/40 -mx-2 px-2 rounded-lg"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      name={item.displayName}
                      avatarPath={item.avatarPath}
                      role={item.role}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.displayName}
                      </p>
                      <p className="truncate text-xs text-muted">
                        @{item.username}{item.bio ? ` · ${item.bio}` : ''}
                      </p>
                    </div>
                  </div>
                  <UserBadgeChips role={item.role} level={item.level} />
                </Link>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </SectionDrawerLayout>
  );
}
