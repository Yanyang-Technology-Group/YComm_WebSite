'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Button,
  Chip,
  Input,
  Label,
  ListBox,
  Select,
  Separator,
  Spinner,
  Switch,
  TextArea,
  TextField,
  buttonVariants,
  toast,
} from '@heroui/react';
import {
  ExternalLink,
  FileText,
  Github,
  KeyRound,
  Laptop,
  Palette,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, apiUpload, getErrorMessage } from '../lib/api-client';
import {
  BIND_RESULT_MESSAGES,
  OAUTH_PROVIDER_LABELS,
  OAUTH_PROVIDERS,
  type OAuthProvider,
  SOCIAL_VISIBILITY_OPTIONS,
  THEME_COLOURS,
  THEME_MODES,
} from '../lib/constants';
import { formatDateTime, formatRelativeTime, isStaff } from '../lib/format';
import type {
  ActiveSessionItem,
  NotificationPreferences,
  ProfileDetail,
  SocialVisibility,
  TrustedDeviceItem,
} from '../lib/types';
import { useApp } from './AppProviders';
import { CaptchaWidget } from './CaptchaWidget';
import { MarkdownEditor } from './MarkdownEditor';
import { SectionDrawerLayout, type DrawerSectionItem } from './SectionDrawerLayout';
import { UserAvatar, UserBadgeChips } from './UserIdentity';

interface MyTopicRow {
  id: string;
  title: string;
  reply_count: number;
  view_count: number;
  created_at: string;
  board_slug: string;
}

interface MyPostRow {
  id: string;
  content_md: string;
  created_at: string;
  topic_id: string;
  topic_title: string;
  board_slug: string;
}

interface MyResourceRow {
  id: string;
  title: string;
  status: string;
  download_count: number;
  created_at: string;
}

export function DashboardClient({ bindResult }: { bindResult?: string }) {
  const { siteConfig, auth, authLoading, refreshAuth, themeColour, themeMode, setThemePreference } =
    useApp();

  const [tab, setTab] = useState<'profile' | 'appearance' | 'content' | 'security'>('profile');
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileDetail | null>(null);

  // Profile form
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [homepageMd, setHomepageMd] = useState('');
  const [followingVis, setFollowingVis] = useState<SocialVisibility>('public');
  const [followersVis, setFollowersVis] = useState<SocialVisibility>('public');
  const [homepageVis, setHomepageVis] = useState<SocialVisibility>('public');
  const [searchable, setSearchable] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Notifications
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences | null>(null);

  // Content
  const [myTopics, setMyTopics] = useState<MyTopicRow[] | null>(null);
  const [myPosts, setMyPosts] = useState<MyPostRow[] | null>(null);
  const [myResources, setMyResources] = useState<MyResourceRow[] | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);

  // Security
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [devices, setDevices] = useState<TrustedDeviceItem[]>([]);
  const [currentDeviceHash, setCurrentDeviceHash] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [deleteCaptcha, setDeleteCaptcha] = useState('');
  const [deleteCaptchaReset, setDeleteCaptchaReset] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ user: ProfileDetail }>('/api/auth/profile');
      const u = res.user;
      setProfile(u);
      setDisplayName(u.displayName);
      setBio(u.bio);
      setAvatarPath(u.avatarPath);
      setHomepageMd(u.homepageMd ?? '');
      setFollowingVis(u.followingVisibility);
      setFollowersVis(u.followersVisibility);
      setHomepageVis(u.homepageVisibility);
      setSearchable(u.searchable !== false);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const loadNotifPrefs = async () => {
    try {
      const res = await apiFetch<{ preferences: NotificationPreferences }>(
        '/api/users/me/notification-preferences',
      );
      setNotifPrefs(res.preferences);
    } catch {
      // ignore
    }
  };

  const loadSecurityLists = async () => {
    const [sessRes, devRes] = await Promise.allSettled([
      apiFetch<{ sessions: ActiveSessionItem[] }>('/api/auth/sessions'),
      apiFetch<{ devices: TrustedDeviceItem[]; currentDeviceHash: string }>(
        '/api/auth/trusted-devices',
      ),
    ]);
    if (sessRes.status === 'fulfilled') {
      setSessions(sessRes.value.sessions ?? []);
    }
    if (devRes.status === 'fulfilled') {
      setDevices(devRes.value.devices ?? []);
      setCurrentDeviceHash(devRes.value.currentDeviceHash ?? null);
    }
  };

  const loadContent = async () => {
    setLoadingContent(true);
    const [tRes, pRes, rRes] = await Promise.allSettled([
      apiFetch<{ topics: MyTopicRow[] }>('/api/auth/me/topics'),
      apiFetch<{ posts: MyPostRow[] }>('/api/auth/me/posts'),
      apiFetch<{ resources: MyResourceRow[] }>('/api/auth/me/resources'),
    ]);
    if (tRes.status === 'fulfilled') setMyTopics(tRes.value.topics ?? []);
    if (pRes.status === 'fulfilled') setMyPosts(pRes.value.posts ?? []);
    if (rRes.status === 'fulfilled') setMyResources(rRes.value.resources ?? []);
    setLoadingContent(false);
  };

  useEffect(() => {
    if (!authLoading && auth) {
      void loadProfile();
      void loadNotifPrefs();
    } else if (!authLoading && !auth) {
      setLoading(false);
    }
  }, [authLoading, auth]);

  const handleTabChange = (next: typeof tab) => {
    setTab(next);
    if (next === 'content' && myTopics === null) void loadContent();
    if (next === 'security') void loadSecurityLists();
  };

  if (!authLoading && !auth) {
    return (
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="text-xl font-semibold">请先登录</h1>
        <p className="text-sm text-muted">登录后即可管理个人资料、隐私偏好、主题与登录设备。</p>
        <Link
          href="/login"
          className={buttonVariants({ variant: 'primary', size: 'sm' })}
        >
          前往登录
        </Link>
      </div>
    );
  }

  if (loading || !profile) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  const bindBanner = bindResult ? BIND_RESULT_MESSAGES[bindResult] : undefined;
  const accountProviders = OAUTH_PROVIDERS.filter((provider) =>
    siteConfig.oauthProviders.includes(provider) || profile.oauthProviders.includes(provider),
  );

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const res = await apiUpload<{ url: string }>('/api/uploads/images', file, 'file');
      setAvatarPath(res.url);
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: { avatarPath: res.url },
      });
      await refreshAuth();
      toast.success('头像已更新');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: {
          displayName: displayName.trim(),
          bio: bio.trim(),
          homepageMd,
          followingVisibility: followingVis,
          followersVisibility: followersVis,
          homepageVisibility: homepageVis,
          searchable,
        },
      });
      await refreshAuth();
      toast.success('个人资料与隐私设置已保存');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTogglePref = async (key: keyof NotificationPreferences, value: boolean) => {
    const previous = notifPrefs;
    setNotifPrefs((prev) => (prev ? { ...prev, [key]: value } : prev));
    try {
      const res = await apiFetch<{ preferences: NotificationPreferences }>(
        '/api/users/me/notification-preferences',
        { method: 'PATCH', body: { [key]: value } },
      );
      setNotifPrefs(res.preferences);
    } catch (err) {
      setNotifPrefs(previous);
      toast.danger(getErrorMessage(err));
    }
  };

  const handlePasswordSubmit = async () => {
    if (!newPassword) return;
    setBusyAction('password');
    try {
      if (profile.hasPassword) {
        await apiFetch('/api/auth/change-password', {
          method: 'POST',
          body: { currentPassword, newPassword },
        });
        toast.success('密码已修改');
      } else {
        await apiFetch('/api/auth/set-password', {
          method: 'POST',
          body: { newPassword },
        });
        toast.success('密码已创建，之后也可使用用户名和密码登录');
        await loadProfile();
      }
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleChangeEmail = async () => {
    if (!newEmail.trim()) return;
    setBusyAction('email');
    try {
      await apiFetch('/api/auth/change-email', {
        method: 'POST',
        body: { email: newEmail.trim() },
      });
      setNewEmail('');
      toast.success('更换邮箱请求已提交，请查收新邮箱验证链接');
      await loadProfile();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBindInvite = async () => {
    if (!inviteCode.trim()) return;
    setBusyAction('invite');
    try {
      await apiFetch('/api/auth/bind-invite', {
        method: 'POST',
        body: { code: inviteCode.trim() },
      });
      setInviteCode('');
      toast.success('注册码绑定成功');
      await loadProfile();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnlinkProvider = async (provider: OAuthProvider) => {
    setBusyAction('unlink');
    try {
      await apiFetch('/api/auth/oauth/unlink', {
        method: 'POST',
        body: { provider },
      });
      toast.success(`已解除 ${OAUTH_PROVIDER_LABELS[provider]} 绑定`);
      await loadProfile();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await apiFetch(`/api/auth/sessions/${sessionId}`, { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      toast.success('已退出该会话');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      const res = await apiFetch<{ revokedCount: number }>('/api/auth/sessions/revoke-others', {
        method: 'POST',
      });
      toast.success(`已退出其他 ${res.revokedCount} 个会话`);
      await loadSecurityLists();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  const handleRevokeDevice = async (deviceId: string) => {
    try {
      await apiFetch(`/api/auth/trusted-devices/${deviceId}`, { method: 'DELETE' });
      toast.success('已撤销该受信任设备');
      await loadSecurityLists();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  const handleRequestDeletion = async () => {
    setBusyAction('delete');
    try {
      await apiFetch('/api/auth/delete-account', {
        method: 'POST',
        body: { ...(deleteCaptcha ? { captchaToken: deleteCaptcha } : {}) },
      });
      toast.success('已向绑定邮箱发送注销确认链接，请查收');
      setDeleteCaptchaReset((n) => n + 1);
      setDeleteCaptcha('');
    } catch (err) {
      toast.danger(getErrorMessage(err));
      setDeleteCaptchaReset((n) => n + 1);
      setDeleteCaptcha('');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelDeletion = async () => {
    setBusyAction('cancel-delete');
    try {
      await apiFetch('/api/auth/cancel-deletion', { method: 'POST' });
      toast.success('已取消注销申请');
      await loadProfile();
      await refreshAuth();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const drawerItems: DrawerSectionItem[] = [
    { id: 'profile', label: '资料与隐私', icon: <UserIcon className="size-4" /> },
    { id: 'appearance', label: '外观与通知', icon: <Palette className="size-4" /> },
    { id: 'content', label: '我的内容', icon: <FileText className="size-4" /> },
    { id: 'security', label: '安全与设备', icon: <Shield className="size-4" /> },
  ];

  const drawerLinks = [
    {
      href: `/users/${encodeURIComponent(profile.username)}`,
      label: '公开主页',
      icon: <UserIcon className="size-4" />,
    },
    ...(isStaff(profile.role)
      ? [{ href: '/admin', label: '管理后台', icon: <ShieldCheck className="size-4" /> }]
      : []),
  ];

  const topHeader = (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 border-b border-separator pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <UserAvatar
            name={profile.displayName}
            avatarPath={avatarPath}
            role={profile.role}
            size="lg"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-semibold tracking-tight">{profile.displayName}</span>
              <UserBadgeChips role={profile.role} level={profile.level} showMemberRole />
            </div>
            <p className="text-sm text-muted">
              @{profile.username} · {profile.email}
            </p>
          </div>
        </div>
      </header>

      {bindBanner ? (
        <Alert status={bindBanner.status} className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{bindBanner.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      {profile.state === 'muted' ? (
        <Alert status="warning" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>当前账号处于禁言状态</Alert.Title>
            <Alert.Description>
              {profile.muteReason ? `原因：${profile.muteReason}。` : ''}
              {profile.mutedUntil ? `截止至 ${formatDateTime(profile.mutedUntil)}。` : ''}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      {profile.state === 'deleting' ? (
        <Alert status="danger" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>账号处于注销冷静期</Alert.Title>
            <Alert.Description className="flex flex-wrap items-center gap-3">
              <span>如非本人操作或决定保留账号，可立即撤销注销申请。</span>
              <Button
                size="sm"
                variant="secondary"
                isDisabled={busyAction === 'cancel-delete'}
                onPress={() => void handleCancelDeletion()}
              >
                取消注销
              </Button>
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
    </div>
  );

  return (
    <SectionDrawerLayout
      title="个人中心"
      activeId={tab}
      items={drawerItems}
      links={drawerLinks}
      onSelect={(next) => handleTabChange(next as typeof tab)}
      topHeader={topHeader}
    >
      {/* 资料与隐私 */}
      {tab === 'profile' ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-4 border-b border-separator pb-5">
            <UserAvatar
              name={displayName || profile.username}
              avatarPath={avatarPath}
              role={profile.role}
              size="lg"
            />
            <div className="flex flex-col gap-1.5">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
              />
              <Button
                size="sm"
                variant="secondary"
                isDisabled={uploadingAvatar}
                onPress={() => avatarInputRef.current?.click()}
              >
                <Upload className="size-3.5" />
                {uploadingAvatar ? '上传中…' : '更换头像'}
              </Button>
              <span className="text-xs text-muted">支持 PNG / JPG / WebP。</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField fullWidth>
              <Label>显示昵称</Label>
              <Input
                variant="secondary"
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </TextField>
            <TextField fullWidth>
              <Label>个人简介</Label>
              <TextArea
                variant="secondary"
                rows={2}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </TextField>
          </div>

          <div className="flex flex-col gap-2">
            <Label>自定义主页内容（Markdown）</Label>
            <MarkdownEditor
              value={homepageMd}
              onChange={setHomepageMd}
              rows={6}
              maxLength={8000}
              ariaLabel="自定义主页 Markdown"
            />
          </div>

          <Separator />

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold">隐私与可见度设置</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                { label: '个人主页可见度', value: homepageVis, set: setHomepageVis },
                { label: '关注列表可见度', value: followingVis, set: setFollowingVis },
                { label: '粉丝列表可见度', value: followersVis, set: setFollowersVis },
              ].map((field) => (
                <Select
                  key={field.label}
                  fullWidth
                  selectedKey={field.value}
                  onSelectionChange={(k) => field.set(String(k) as SocialVisibility)}
                >
                  <Label>{field.label}</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {SOCIAL_VISIBILITY_OPTIONS.map((opt) => (
                        <ListBox.Item key={opt.id} id={opt.id} textValue={opt.label}>
                          {opt.label}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      ))}
                    </ListBox>
                  </Select.Popover>
                </Select>
              ))}
            </div>

            <Switch isSelected={searchable} onChange={setSearchable}>
              <Switch.Content className="justify-between sm:w-80">
                <Label className="text-sm">允许在全站搜索中被其他成员搜到</Label>
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
              </Switch.Content>
            </Switch>
          </section>

          <div className="flex justify-end">
            <Button
              variant="primary"
              isDisabled={savingProfile}
              onPress={() => void handleSaveProfile()}
            >
              {savingProfile ? '保存中…' : '保存资料与隐私设置'}
            </Button>
          </div>
        </div>
      ) : null}

      {/* 外观与通知 */}
      {tab === 'appearance' ? (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3 border-b border-separator pb-6">
            <h2 className="text-base font-semibold">主题色与明暗模式</h2>
            <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {THEME_COLOURS.map((item) => (
                <Button
                  key={item.id}
                  size="sm"
                  variant={themeColour === item.id ? 'secondary' : 'outline'}
                  className="justify-start gap-2"
                  onPress={() => void setThemePreference(item.id, themeMode)}
                >
                  <span
                    className="size-3 rounded-full border border-separator"
                    style={{ backgroundColor: item.swatch }}
                  />
                  {item.label}
                </Button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {THEME_MODES.map((m) => (
                <Button
                  key={m.id}
                  size="sm"
                  variant={themeMode === m.id ? 'primary' : 'secondary'}
                  onPress={() => void setThemePreference(themeColour, m.id)}
                >
                  {m.label}
                </Button>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">站内通知偏好</h2>
            {!notifPrefs ? (
              <p className="text-sm text-muted">正在加载通知偏好…</p>
            ) : (
              <div className="divide-y divide-separator border-y border-separator">
                {[
                  { key: 'comments' as const, label: '回复通知', desc: '当他人回复你的主题时提醒' },
                  { key: 'likes' as const, label: '点赞通知', desc: '当他人点赞你的帖子时提醒' },
                  { key: 'shares' as const, label: '分享通知', desc: '当他人分享你的主题时提醒' },
                  { key: 'views' as const, label: '浏览通知', desc: '同一访客 24 小时内仅提醒一次' },
                  { key: 'official' as const, label: '管理与系统通知', desc: '包含审核结果、删帖与处罚提醒' },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-4 py-3.5">
                    <div>
                      <p className="text-sm font-medium">{item.label}</p>
                      <p className="text-xs text-muted">{item.desc}</p>
                    </div>
                    <Switch
                      isSelected={notifPrefs[item.key]}
                      onChange={(val) => void handleTogglePref(item.key, val)}
                      aria-label={item.label}
                    >
                      <Switch.Content>
                        <Switch.Control>
                          <Switch.Thumb />
                        </Switch.Control>
                      </Switch.Content>
                    </Switch>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* 我的内容 */}
      {tab === 'content' ? (
        <div className="flex flex-col gap-8">
          {loadingContent ? (
            <div className="flex justify-center py-10"><Spinner size="sm" /></div>
          ) : (
            <>
              <section>
                <h2 className="border-b border-separator pb-2 text-sm font-semibold">
                  我发布的主题 ({myTopics?.length ?? 0})
                </h2>
                {!myTopics || myTopics.length === 0 ? (
                  <p className="py-5 text-sm text-muted">暂无主题记录</p>
                ) : (
                  <div className="divide-y divide-separator border-b border-separator">
                    {myTopics.map((topic) => (
                      <Link
                        key={topic.id}
                        href={`/forum/${encodeURIComponent(topic.board_slug)}/${topic.id}`}
                        className="flex items-center justify-between gap-3 py-3 -mx-2 px-2 rounded-lg transition-colors hover:bg-surface-secondary/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{topic.title}</p>
                          <p className="text-xs text-muted tabular-nums">
                            {topic.reply_count} 回复 · {topic.view_count} 浏览 · {formatRelativeTime(topic.created_at)}
                          </p>
                        </div>
                        <ExternalLink className="size-3.5 shrink-0 text-muted" />
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              <section>
                <h2 className="border-b border-separator pb-2 text-sm font-semibold">
                  我的回复 ({myPosts?.length ?? 0})
                </h2>
                {!myPosts || myPosts.length === 0 ? (
                  <p className="py-5 text-sm text-muted">暂无回复记录</p>
                ) : (
                  <div className="divide-y divide-separator border-b border-separator">
                    {myPosts.map((post) => (
                      <Link
                        key={post.id}
                        href={`/forum/${encodeURIComponent(post.board_slug)}/${post.topic_id}`}
                        className="flex items-center justify-between gap-3 py-3 -mx-2 px-2 rounded-lg transition-colors hover:bg-surface-secondary/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-accent">{post.topic_title}</p>
                          <p className="mt-0.5 line-clamp-1 text-sm text-foreground">{post.content_md}</p>
                          <p className="text-xs text-muted">
                            {formatRelativeTime(post.created_at)}
                          </p>
                        </div>
                        <ExternalLink className="size-3.5 shrink-0 text-muted" />
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              <section>
                <h2 className="border-b border-separator pb-2 text-sm font-semibold">
                  我上传的资源 ({myResources?.length ?? 0})
                </h2>
                {!myResources || myResources.length === 0 ? (
                  <p className="py-5 text-sm text-muted">暂无上传资源</p>
                ) : (
                  <div className="divide-y divide-separator border-b border-separator">
                    {myResources.map((res) => (
                      <div key={res.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{res.title}</p>
                          <p className="text-xs text-muted tabular-nums">
                            下载 {res.download_count} 次 · {formatRelativeTime(res.created_at)}
                          </p>
                        </div>
                        <Chip size="sm" variant="tertiary">{res.status}</Chip>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      ) : null}

      {/* 安全与设备 */}
      {tab === 'security' ? (
        <div className="flex flex-col gap-8">
          {/* 密码 */}
          <section className="flex flex-col gap-3 border-b border-separator pb-6">
            <h2 className="text-base font-semibold">
              {profile.hasPassword ? '修改密码' : '设置登录密码'}
            </h2>
            <div className="grid max-w-lg grid-cols-1 gap-3">
              {profile.hasPassword ? (
                <TextField fullWidth>
                  <Label>当前密码</Label>
                  <Input
                    type="password"
                    variant="secondary"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </TextField>
              ) : null}
              <TextField fullWidth>
                <Label>新密码</Label>
                <Input
                  type="password"
                  variant="secondary"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="至少 8 位，同时包含大小写字母"
                />
              </TextField>
              <div>
                <Button
                  variant="primary"
                  isDisabled={busyAction === 'password' || !newPassword}
                  onPress={() => void handlePasswordSubmit()}
                >
                  {profile.hasPassword ? '更新密码' : '创建密码'}
                </Button>
              </div>
            </div>
          </section>

          {/* 邮箱与注册码 */}
          <section className="grid grid-cols-1 gap-6 border-b border-separator pb-6 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <h2 className="text-base font-semibold">更换绑定邮箱</h2>
              <p className="text-xs text-muted">当前邮箱：{profile.email}</p>
              <TextField fullWidth aria-label="新邮箱">
                <Input
                  type="email"
                  variant="secondary"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="输入新的电子邮箱"
                />
              </TextField>
              <div>
                <Button
                  variant="secondary"
                  isDisabled={busyAction === 'email' || !newEmail.trim()}
                  onPress={() => void handleChangeEmail()}
                >
                  发送新邮箱验证
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <h2 className="text-base font-semibold">注册码绑定</h2>
              {profile.inviteBound ? (
                <p className="text-sm text-muted">
                  已绑定注册码：<code className="rounded bg-surface-secondary px-1.5 py-0.5">{profile.inviteCode}</code>
                </p>
              ) : (
                <>
                  <p className="text-xs text-muted">绑定后可访问需要注册码的版块和下载资源。</p>
                  <TextField fullWidth aria-label="注册码">
                    <Input
                      variant="secondary"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder="输入注册码"
                    />
                  </TextField>
                  <div>
                    <Button
                      variant="secondary"
                      isDisabled={busyAction === 'invite' || !inviteCode.trim()}
                      onPress={() => void handleBindInvite()}
                    >
                      立即绑定
                    </Button>
                  </div>
                </>
              )}
            </div>
          </section>

          {accountProviders.map((provider) => {
            const label = OAUTH_PROVIDER_LABELS[provider];
            const linked = profile.oauthProviders.includes(provider);
            const Icon = provider === 'github' ? Github : KeyRound;
            return (
              <section key={provider} className="flex flex-wrap items-center justify-between gap-4 border-b border-separator pb-6">
                <div>
                  <h2 className="inline-flex items-center gap-2 text-base font-semibold">
                    <Icon className="size-4" aria-hidden="true" />
                    {label} 登录绑定
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    {linked
                      ? `当前账号已绑定 ${label}。若未设置密码，须先创建密码才能解绑。`
                      : `绑定后可使用 ${label} 登录。`}
                  </p>
                </div>
                {linked ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={`解除 ${label} 绑定`}
                    isDisabled={busyAction === 'unlink'}
                    onPress={() => void handleUnlinkProvider(provider)}
                  >
                    解除绑定
                  </Button>
                ) : (
                  <a
                    href={`/api/auth/${provider}?bind=1`}
                    className={buttonVariants({ size: 'sm', variant: 'primary' })}
                  >
                    绑定 {label}
                  </a>
                )}
              </section>
            );
          })}

          {/* 活跃会话 */}
          <section className="flex flex-col gap-3 border-b border-separator pb-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">活跃登录会话</h2>
                <p className="text-xs text-muted">可远程退出其他浏览器或设备上的登录态。</p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                isDisabled={sessions.filter((s) => !s.isCurrent).length === 0}
                onPress={() => void handleRevokeOtherSessions()}
              >
                退出所有其他会话
              </Button>
            </div>
            <div className="divide-y divide-separator border-y border-separator">
              {sessions.length === 0 ? (
                <p className="py-4 text-xs text-muted">暂无会话信息</p>
              ) : (
                sessions.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Laptop className="size-4 shrink-0 text-muted" />
                        <span className="truncate text-sm font-medium">
                          {s.deviceLabel || '未知设备'}
                        </span>
                        {s.isCurrent ? (
                          <Chip size="sm" variant="soft" color="accent">当前会话</Chip>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        IP: {s.ip || '—'} · 最近活跃 {formatRelativeTime(s.lastSeenAt)}
                      </p>
                    </div>
                    {!s.isCurrent ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-danger"
                        onPress={() => void handleRevokeSession(s.id)}
                      >
                        退出
                      </Button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </section>

          {/* 受信任设备 */}
          <section className="flex flex-col gap-3 border-b border-separator pb-6">
            <div>
              <h2 className="text-base font-semibold">受信任设备</h2>
              <p className="text-xs text-muted">撤销后该设备上的会话会一并失效，下次登录须重新确认邮箱。</p>
            </div>
            <div className="divide-y divide-separator border-y border-separator">
              {devices.length === 0 ? (
                <p className="py-4 text-xs text-muted">暂无受信任设备记录</p>
              ) : (
                devices.map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {d.deviceLabel || '未命名设备'}
                        </span>
                        {currentDeviceHash && d.deviceHash === currentDeviceHash ? (
                          <Chip size="sm" variant="soft" color="success">本机</Chip>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        最近使用 {formatRelativeTime(d.lastUsedAt)} · 信任于 {formatDateTime(d.createdAt)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger"
                      onPress={() => void handleRevokeDevice(d.id)}
                    >
                      <Trash2 className="size-3.5" />
                      撤销
                    </Button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* 注销账号 */}
          <section className="flex flex-col gap-3">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-danger">
              <ShieldAlert className="size-4" />
              申请注销账号
            </h2>
            <p className="text-xs leading-relaxed text-muted">
              点击后将向 {profile.email} 发送确认链接；确认后进入 3 天冷静期，期满后账号将被永久注销。
            </p>
            <CaptchaWidget onTokenChange={setDeleteCaptcha} resetSignal={deleteCaptchaReset} />
            <div>
              <Button
                variant="danger"
                isDisabled={busyAction === 'delete' || profile.state === 'deleting'}
                onPress={() => void handleRequestDeletion()}
              >
                发送注销确认邮件
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </SectionDrawerLayout>
  );
}
