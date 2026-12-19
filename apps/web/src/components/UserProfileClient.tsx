'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Chip, Spinner, Tabs, toast } from '@heroui/react';
import { Lock, Settings, UserCheck, UserPlus } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../lib/api-client';
import { LEVEL_NAMES } from '../lib/constants';
import { formatDateTime } from '../lib/format';
import type { FollowedUserItem, UserProfileView } from '../lib/types';
import { useApp } from './AppProviders';
import { MarkdownContent } from './MarkdownContent';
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

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      {/* 扁平资料头部 */}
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
              <h1 className="text-2xl font-semibold tracking-tight">{profile.displayName}</h1>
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

        <div className="flex shrink-0 items-center gap-2">
          {profile.isSelf ? (
            <Link href="/dashboard">
              <Button size="sm" variant="secondary">
                <Settings className="size-4" />
                编辑资料
              </Button>
            </Link>
          ) : (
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
          )}
        </div>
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

      <Tabs
        selectedKey={tab}
        onSelectionChange={(k) => handleTabChange(String(k) as typeof tab)}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="用户主页内容">
            <Tabs.Tab id="homepage">
              个人主页
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="following">
              关注 ({profile.followingCount})
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="followers">
              粉丝 ({profile.followerCount})
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel id="homepage" className="pt-5">
          {!profile.homepageVisible ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted">
              <Lock className="size-4" />
              <span>该用户设置了个人主页可见度限制，当前暂不可见。</span>
            </div>
          ) : profile.homepageMd.trim() ? (
            <MarkdownContent content={profile.homepageMd} />
          ) : (
            <p className="py-8 text-sm text-muted">这位成员还没有撰写自定义主页介绍。</p>
          )}
        </Tabs.Panel>

        <Tabs.Panel id="following" className="pt-5">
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
        </Tabs.Panel>

        <Tabs.Panel id="followers" className="pt-5">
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
        </Tabs.Panel>
      </Tabs>
    </div>
  );
}
