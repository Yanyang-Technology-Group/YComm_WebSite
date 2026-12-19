'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Alert,
  Badge,
  Button,
  Chip,
  Drawer,
  Dropdown,
  Kbd,
  Label,
  Modal,
  Popover,
  SearchField,
  Separator,
  Spinner,
  toast,
} from '@heroui/react';
import {
  Bell,
  CheckCheck,
  Download,
  ExternalLink,
  Home,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Palette,
  Search,
  Settings,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, getErrorMessage } from '../lib/api-client';
import { THEME_COLOURS, THEME_MODES } from '../lib/constants';
import { formatRelativeTime, isStaff } from '../lib/format';
import type { NotificationGroupItem, SearchResults } from '../lib/types';
import { useApp } from './AppProviders';
import { UserAvatar, UserBadgeChips } from './UserIdentity';

const AUTH_ROUTES = new Set([
  '/login',
  '/register',
  '/register/date',
  '/verify-email',
  '/verify-device',
  '/guardian-consent',
  '/forgot-password',
  '/reset-password',
  '/delete-account',
]);

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const {
    siteConfig,
    auth,
    authLoading,
    logout,
    boards,
    categories,
    themeColour,
    themeMode,
    setThemePreference,
    unreadCount,
    refreshUnreadCount,
    setUnreadCount,
  } = useApp();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'all' | 'forum' | 'downloads' | 'users'>('all');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationGroupItem[]>([]);
  const [resendingGate, setResendingGate] = useState<'email' | 'device' | null>(null);

  const isAuthPage = AUTH_ROUTES.has(pathname);
  const isDownloadsSection = pathname.startsWith('/downloads');
  const isAdminSection = pathname.startsWith('/admin');
  const isDashboardSection = pathname.startsWith('/dashboard');
  const staff = isStaff(auth?.user.role);

  // ⌘K / Ctrl+K shortcut for global search.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Debounced live search against /api/forum/search.
  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      setSearchLoading(false);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    const timer = window.setTimeout(() => {
      void apiFetch<SearchResults>(
        `/api/forum/search?q=${encodeURIComponent(trimmed)}&scope=${searchScope}`,
      )
        .then((res) => {
          if (!cancelled) setSearchResults(res);
        })
        .catch(() => {
          if (!cancelled) setSearchResults({ forum: [], users: [], downloads: [] });
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchOpen, searchQuery, searchScope]);

  const loadNotifications = async () => {
    if (!auth) return;
    setNotifLoading(true);
    try {
      const res = await apiFetch<{ groups: NotificationGroupItem[] }>('/api/notifications');
      setNotifications(res.groups ?? []);
    } catch {
      setNotifications([]);
    } finally {
      setNotifLoading(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await apiFetch<{ count: number }>('/api/notifications/read', {
        method: 'POST',
        body: { keys: ['*'] },
      });
      setUnreadCount(res.count ?? 0);
      setNotifications((prev) => prev.map((item) => ({ ...item, unreadCount: 0 })));
      toast.success('已全部标为已读');
    } catch (error) {
      toast.danger(getErrorMessage(error));
    }
  };

  const handleClickNotification = async (item: NotificationGroupItem) => {
    if (item.unreadCount > 0) {
      try {
        const res = await apiFetch<{ count: number }>('/api/notifications/read', {
          method: 'POST',
          body: { keys: [item.key] },
        });
        setUnreadCount(res.count ?? 0);
        setNotifications((prev) =>
          prev.map((entry) => (entry.key === item.key ? { ...entry, unreadCount: 0 } : entry)),
        );
      } catch {
        void refreshUnreadCount();
      }
    }
    setNotifOpen(false);
    if (item.linkUrl) {
      router.push(item.linkUrl);
    }
  };

  const handleResendVerification = async () => {
    setResendingGate('email');
    try {
      await apiFetch('/api/auth/resend-verification', { method: 'POST' });
      toast.success('验证邮件已重新发送，请查收邮箱');
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setResendingGate(null);
    }
  };

  const handleResendDevice = async () => {
    setResendingGate('device');
    try {
      await apiFetch('/api/auth/resend-device', { method: 'POST' });
      toast.success('新设备确认邮件已重新发送');
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setResendingGate(null);
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success('已退出登录');
    router.push('/');
    router.refresh();
  };

  const renderSidebar = (onDone?: () => void) => {
    if (isAdminSection && staff) {
      return (
        <div className="flex flex-col gap-5">
          <div className="px-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-accent" />
              <span className="text-sm font-semibold">治理控制台</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              与社区前台共享扁平骨架，所有操作均经服务端鉴权与审计留痕。
            </p>
          </div>
          <Separator />
          <nav aria-label="管理导航" className="flex flex-col gap-1">
            <Link
              href="/admin"
              onClick={onDone}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors hover:bg-surface-secondary ${
                pathname === '/admin' ? 'bg-surface-secondary font-medium text-foreground' : 'text-muted'
              }`}
            >
              <ShieldCheck className="size-4 shrink-0" />
              综合管理后台
            </Link>
            <Link
              href="/admin/mail"
              onClick={onDone}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors hover:bg-surface-secondary ${
                pathname === '/admin/mail' ? 'bg-surface-secondary font-medium text-foreground' : 'text-muted'
              }`}
            >
              <Mail className="size-4 shrink-0" />
              邮件中心
            </Link>
            <Link
              href="/dashboard"
              onClick={onDone}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted transition-colors hover:bg-surface-secondary"
            >
              <Settings className="size-4 shrink-0" />
              返回个人控制台
            </Link>
          </nav>
        </div>
      );
    }

    if (isDownloadsSection) {
      return (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <p className="px-2.5 pb-1 text-xs font-medium text-muted">下载区分类</p>
            <Link
              href="/downloads"
              onClick={onDone}
              className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors hover:bg-surface-secondary ${
                pathname === '/downloads' ? 'bg-surface-secondary font-medium text-foreground' : 'text-foreground'
              }`}
            >
              <span>全部目录与资源</span>
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/downloads?category=${encodeURIComponent(cat.slug)}`}
                onClick={onDone}
                className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-surface-secondary hover:text-foreground"
              >
                <span className="truncate">{cat.name}</span>
              </Link>
            ))}
          </div>
          <Separator />
          <div className="px-2.5 text-xs leading-relaxed text-muted">
            <p className="font-medium text-foreground">下载与访问说明</p>
            <p className="mt-1.5">
              外链目录支持流式代理和一次性下载链接；本地托管文件支持断点续传。
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <p className="px-2.5 pb-1 text-xs font-medium text-muted">论坛版块</p>
          <Link
            href="/forum"
            onClick={onDone}
            className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors hover:bg-surface-secondary ${
              pathname === '/forum' ? 'bg-surface-secondary font-medium text-foreground' : 'text-foreground'
            }`}
          >
            <span>全部版块</span>
            <span className="text-xs text-muted tabular-nums">
              {boards.reduce((acc, b) => acc + (b.topic_count ?? 0), 0)}
            </span>
          </Link>
          {boards.map((board) => {
            const active = pathname === `/forum/${board.slug}` || pathname.startsWith(`/forum/${board.slug}/`);
            return (
              <Link
                key={board.id}
                href={`/forum/${board.slug}`}
                onClick={onDone}
                className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors hover:bg-surface-secondary ${
                  active ? 'bg-surface-secondary font-medium text-foreground' : 'text-muted hover:text-foreground'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {board.posting_policy === 'staff' ? (
                    <Lock className="size-3.5 shrink-0" />
                  ) : (
                    <MessageSquare className="size-3.5 shrink-0" />
                  )}
                  <span className="truncate">{board.name}</span>
                </span>
                <span className="text-xs tabular-nums">{board.topic_count ?? 0}</span>
              </Link>
            );
          })}
        </div>

        <Separator />

        <div className="flex flex-col gap-1">
          <p className="px-2.5 pb-1 text-xs font-medium text-muted">快捷入口</p>
          <Link
            href="/downloads"
            onClick={onDone}
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-surface-secondary hover:text-foreground"
          >
            <Download className="size-3.5 shrink-0" />
            <span>资源下载区</span>
          </Link>
          {auth ? (
            <Link
              href="/dashboard"
              onClick={onDone}
              className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm transition-colors hover:bg-surface-secondary ${
                isDashboardSection ? 'bg-surface-secondary font-medium text-foreground' : 'text-muted hover:text-foreground'
              }`}
            >
              <Settings className="size-3.5 shrink-0" />
              <span>个人控制台</span>
            </Link>
          ) : null}
          {staff ? (
            <>
              <Link
                href="/admin"
                onClick={onDone}
                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-surface-secondary hover:text-foreground"
              >
                <ShieldCheck className="size-3.5 shrink-0" />
                <span>管理后台</span>
              </Link>
              <Link
                href="/admin/mail"
                onClick={onDone}
                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-surface-secondary hover:text-foreground"
              >
                <Mail className="size-3.5 shrink-0" />
                <span>邮件中心</span>
              </Link>
            </>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-background text-foreground">
      {/* 统一吸顶头部 */}
      <header className="sticky top-0 z-40 border-b border-separator bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-15 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-5">
            {!isAuthPage ? (
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                className="shrink-0 lg:hidden"
                aria-label="打开导航菜单"
                onPress={() => setMobileNavOpen(true)}
              >
                <Menu className="size-5" />
              </Button>
            ) : null}

            <Link href="/" className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              <img
                src="/logo.png"
                alt={siteConfig.name}
                className="size-8 shrink-0 rounded-lg object-cover"
              />
              <span className="flex flex-col leading-tight">
                <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight text-foreground">
                  {siteConfig.name}
                </span>
                <span className="hidden whitespace-nowrap text-[11px] text-muted sm:block">
                  {siteConfig.tagline}
                </span>
              </span>
            </Link>

            <nav aria-label="主导航" className="hidden items-center gap-1 md:flex">
              <Link
                href="/"
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors hover:bg-surface-secondary ${
                  pathname === '/' ? 'bg-surface-secondary font-medium text-foreground' : 'text-muted'
                }`}
              >
                <Home className="size-4" />
                首页
              </Link>
              <Link
                href="/forum"
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors hover:bg-surface-secondary ${
                  pathname.startsWith('/forum') ? 'bg-surface-secondary font-medium text-foreground' : 'text-muted'
                }`}
              >
                <MessageSquare className="size-4" />
                论坛
              </Link>
              <Link
                href="/downloads"
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors hover:bg-surface-secondary ${
                  pathname.startsWith('/downloads') ? 'bg-surface-secondary font-medium text-foreground' : 'text-muted'
                }`}
              >
                <Download className="size-4" />
                下载区
              </Link>
              {staff ? (
                <Link
                  href="/admin"
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors hover:bg-surface-secondary ${
                    pathname.startsWith('/admin') ? 'bg-surface-secondary font-medium text-foreground' : 'text-muted'
                  }`}
                >
                  <ShieldCheck className="size-4" />
                  管理
                </Link>
              ) : null}
            </nav>
          </div>

          {/* 桌面搜索触发按钮 */}
          <div className="hidden flex-1 justify-end sm:flex sm:max-w-xs md:max-w-sm lg:justify-center">
            <Button
              variant="outline"
              size="sm"
              className="w-full max-w-[260px] justify-between border-border bg-surface-secondary/60 px-3 text-muted hover:text-foreground"
              onPress={() => setSearchOpen(true)}
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="size-3.5 shrink-0" />
                <span className="truncate text-xs">搜索帖子、资源或用户…</span>
              </span>
              <Kbd className="hidden sm:inline-flex" variant="light">
                <Kbd.Abbr keyValue="command" />
                <Kbd.Content>K</Kbd.Content>
              </Kbd>
            </Button>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <Button
              isIconOnly
              size="sm"
              variant="ghost"
              className="sm:hidden"
              aria-label="打开全站搜索"
              onPress={() => setSearchOpen(true)}
            >
              <Search className="size-4.5" />
            </Button>

            {/* 通知 Popover */}
            {auth ? (
              <Popover
                isOpen={notifOpen}
                onOpenChange={(open) => {
                  setNotifOpen(open);
                  if (open) void loadNotifications();
                }}
              >
                <Badge.Anchor>
                  <Button isIconOnly size="sm" variant="ghost" aria-label="通知中心">
                    <Bell className="size-4.5" />
                  </Button>
                  {unreadCount > 0 ? (
                    <Badge color="danger" size="sm" className="tabular-nums">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </Badge>
                  ) : null}
                </Badge.Anchor>
                <Popover.Content className="w-80 sm:w-96" placement="bottom end">
                  <Popover.Dialog>
                    <div className="flex items-center justify-between">
                      <Popover.Heading className="text-sm font-semibold">
                        站内通知 {unreadCount > 0 ? `(${unreadCount})` : ''}
                      </Popover.Heading>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        isDisabled={unreadCount === 0}
                        onPress={() => void handleMarkAllRead()}
                      >
                        <CheckCheck className="size-3.5" />
                        全部已读
                      </Button>
                    </div>
                    <Separator className="my-2.5" />
                    <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
                      {notifLoading ? (
                        <div className="flex items-center justify-center py-8">
                          <Spinner size="sm" />
                        </div>
                      ) : notifications.length === 0 ? (
                        <p className="py-8 text-center text-xs text-muted">暂无通知</p>
                      ) : (
                        notifications.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => void handleClickNotification(item)}
                            className={`flex cursor-pointer flex-col gap-1 rounded-xl p-2.5 text-left transition-colors hover:bg-surface-secondary ${
                              item.isAdmin
                                ? 'bg-warning-soft/50'
                                : item.unreadCount > 0
                                  ? 'bg-accent-soft/50'
                                  : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-medium text-foreground">
                                {item.title}
                              </span>
                              {item.unreadCount > 0 ? (
                                <Chip size="sm" color="accent" variant="soft" className="shrink-0 tabular-nums">
                                  {item.unreadCount}
                                </Chip>
                              ) : null}
                            </div>
                            {item.body ? (
                              <p className="line-clamp-2 text-xs text-muted">{item.body}</p>
                            ) : null}
                            <span className="text-[11px] text-muted">
                              {formatRelativeTime(item.latestAt)}
                              {item.count > 1 ? ` · 共 ${item.count} 次` : ''}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </Popover.Dialog>
                </Popover.Content>
              </Popover>
            ) : null}

            {/* 主题外观 Popover（7 色 + 跟随系统/浅色/深色） */}
            <Popover>
              <Button isIconOnly size="sm" variant="ghost" aria-label="主题与配色设置">
                <Palette className="size-4.5" />
              </Button>
              <Popover.Content className="w-72" placement="bottom end">
                <Popover.Dialog>
                  <Popover.Heading className="text-sm font-semibold">外观与主题色</Popover.Heading>
                  <p className="mt-1 text-xs text-muted">
                    {auth ? '修改将同步保存到当前账号偏好。' : '保存在本地浏览器，登录后可跨设备同步。'}
                  </p>
                  <Separator className="my-3" />
                  <div className="grid grid-cols-2 gap-1.5">
                    {THEME_COLOURS.map((item) => (
                      <Button
                        key={item.id}
                        size="sm"
                        variant={themeColour === item.id ? 'secondary' : 'ghost'}
                        className="justify-start gap-2 px-2.5"
                        onPress={() => void setThemePreference(item.id, themeMode)}
                      >
                        <span
                          className="size-3 shrink-0 rounded-full border border-separator"
                          style={{ backgroundColor: item.swatch }}
                        />
                        <span className="text-xs">{item.label}</span>
                      </Button>
                    ))}
                  </div>
                  <Separator className="my-3" />
                  <div className="grid grid-cols-3 gap-1">
                    {THEME_MODES.map((m) => (
                      <Button
                        key={m.id}
                        size="sm"
                        variant={themeMode === m.id ? 'secondary' : 'ghost'}
                        className="text-xs"
                        onPress={() => void setThemePreference(themeColour, m.id)}
                      >
                        {m.label}
                      </Button>
                    ))}
                  </div>
                </Popover.Dialog>
              </Popover.Content>
            </Popover>

            {/* 用户菜单 / 登录注册 */}
            {authLoading ? (
              <div className="w-16" />
            ) : auth ? (
              <Dropdown>
                <Dropdown.Trigger
                  aria-label="当前用户菜单"
                  className="flex cursor-pointer items-center gap-2 rounded-full p-0.5 transition-colors hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-focus sm:pe-2"
                >
                  <UserAvatar
                    name={auth.user.displayName}
                    avatarPath={auth.user.avatarPath}
                    role={auth.user.role}
                    size="sm"
                  />
                  <span className="hidden max-w-28 truncate text-xs font-medium sm:inline">
                    {auth.user.displayName}
                  </span>
                </Dropdown.Trigger>
                <Dropdown.Popover placement="bottom end">
                  <Dropdown.Menu
                    onAction={(key) => {
                      if (key === 'account-header' || key === 'profile') {
                        router.push(`/users/${encodeURIComponent(auth.user.username)}`);
                      } else if (key === 'dashboard') router.push('/dashboard');
                      else if (key === 'admin') router.push('/admin');
                      else if (key === 'mail') router.push('/admin/mail');
                      else if (key === 'logout') void handleLogout();
                    }}
                  >
                    <Dropdown.Item id="account-header" textValue={auth.user.displayName}>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold">{auth.user.displayName}</span>
                          <UserBadgeChips role={auth.user.role} level={auth.user.level} />
                        </div>
                        <span className="text-xs text-muted">@{auth.user.username}</span>
                      </div>
                    </Dropdown.Item>
                    <Separator />
                    <Dropdown.Item id="profile" textValue="个人主页">
                      <UserIcon className="size-4 shrink-0 text-muted" />
                      <Label>我的主页</Label>
                    </Dropdown.Item>
                    <Dropdown.Item id="dashboard" textValue="个人控制台">
                      <Settings className="size-4 shrink-0 text-muted" />
                      <Label>个人控制台</Label>
                    </Dropdown.Item>
                    {staff ? (
                      <>
                        <Dropdown.Item id="admin" textValue="管理后台">
                          <ShieldCheck className="size-4 shrink-0 text-muted" />
                          <Label>管理后台</Label>
                        </Dropdown.Item>
                        <Dropdown.Item id="mail" textValue="邮件中心">
                          <Mail className="size-4 shrink-0 text-muted" />
                          <Label>邮件中心</Label>
                        </Dropdown.Item>
                      </>
                    ) : null}
                    <Separator />
                    <Dropdown.Item id="logout" textValue="退出登录" variant="danger">
                      <LogOut className="size-4 shrink-0" />
                      <Label>退出登录</Label>
                    </Dropdown.Item>
                  </Dropdown.Menu>
                </Dropdown.Popover>
              </Dropdown>
            ) : (
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" onPress={() => router.push('/login')}>
                  登录
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  className="hidden sm:inline-flex"
                  onPress={() => router.push('/register')}
                >
                  注册
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 全局账号门禁提示条 */}
      {auth && !isAuthPage ? (
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-3 pt-4 sm:px-6">
          {auth.needsBirthDate ? (
            <Alert status="warning" className="rounded-xl shadow-none">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>请补填出生日期以继续使用社区功能</Alert.Title>
                <Alert.Description>
                  根据《儿童个人信息保护规则》，账号须完成出生日期登记。
                  <Link href="/register/date" className="ml-2 font-medium text-accent underline">
                    立即补填
                  </Link>
                </Alert.Description>
              </Alert.Content>
            </Alert>
          ) : null}
          {auth.needsEmailVerification ? (
            <Alert status="warning" className="rounded-xl shadow-none">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>邮箱尚未验证（{auth.email}）</Alert.Title>
                <Alert.Description className="flex flex-wrap items-center gap-2">
                  <span>
                    未验证账号无法发帖或访问受限内容
                    {auth.verificationGraceEndsAt
                      ? `，请在 ${new Date(auth.verificationGraceEndsAt).toLocaleString('zh-CN')} 前完成验证。`
                      : '。'}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    isDisabled={resendingGate === 'email'}
                    onPress={() => void handleResendVerification()}
                  >
                    {resendingGate === 'email' ? '发送中…' : '重发验证邮件'}
                  </Button>
                  <Link href="/verify-email" className="text-xs font-medium text-accent underline">
                    输入验证码 / 说明
                  </Link>
                </Alert.Description>
              </Alert.Content>
            </Alert>
          ) : null}
          {!auth.needsEmailVerification && auth.pendingDevice ? (
            <Alert status="accent" className="rounded-xl shadow-none">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>当前为新设备登录，尚未确认</Alert.Title>
                <Alert.Description className="flex flex-wrap items-center gap-2">
                  <span>请点击发送至 {auth.email} 的设备确认链接后刷新页面。</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    isDisabled={resendingGate === 'device'}
                    onPress={() => void handleResendDevice()}
                  >
                    {resendingGate === 'device' ? '发送中…' : '重发确认邮件'}
                  </Button>
                  <Link href="/verify-device" className="text-xs font-medium text-accent underline">
                    前往确认页
                  </Link>
                </Alert.Description>
              </Alert.Content>
            </Alert>
          ) : null}
        </div>
      ) : null}

      {/* 主体布局 */}
      {isAuthPage ? (
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 sm:py-16">
          {children}
        </main>
      ) : (
        <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-8 px-3 py-6 sm:px-6 lg:grid-cols-[224px_minmax(0,1fr)] lg:gap-10 lg:py-8">
          <aside className="hidden lg:block lg:border-r lg:border-separator lg:pr-6">
            <div className="sticky top-22">{renderSidebar()}</div>
          </aside>
          <main className="min-w-0">{children}</main>
        </div>
      )}

      {/* 克制扁平页脚 */}
      <footer className="mt-auto border-t border-separator">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-xs text-muted sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-medium text-foreground">{siteConfig.name}</span>
              <span>协议版本 {siteConfig.legalVersion}</span>
              <span>版本 {siteConfig.appVersion}</span>
              {siteConfig.icp ? <span>{siteConfig.icp}</span> : null}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {siteConfig.legalDocs.map((doc) => (
                <Link key={doc.href} href={doc.href} className="hover:text-foreground hover:underline">
                  {doc.label}
                </Link>
              ))}
              <a
                href={`mailto:${siteConfig.contact.email}`}
                className="hover:text-foreground hover:underline"
              >
                {siteConfig.contact.email}
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>AGPL-3.0 开源协议</span>
            <a
              href={siteConfig.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
            >
              GitHub
              <ExternalLink className="size-3" />
            </a>
            <a
              href={siteConfig.mirrorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
            >
              Gitee
              <ExternalLink className="size-3" />
            </a>
          </div>
        </div>
      </footer>

      {/* 移动端导航 Drawer */}
      <Drawer.Backdrop variant="opaque" isOpen={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <Drawer.Content placement="left">
          <Drawer.Dialog className="w-72 max-w-[85vw] bg-overlay">
            <Drawer.CloseTrigger />
            <Drawer.Header>
              <Drawer.Heading>{siteConfig.name}</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  size="sm"
                  variant={pathname === '/' ? 'primary' : 'secondary'}
                  onPress={() => {
                    router.push('/');
                    setMobileNavOpen(false);
                  }}
                >
                  首页
                </Button>
                <Button
                  size="sm"
                  variant={pathname.startsWith('/forum') ? 'primary' : 'secondary'}
                  onPress={() => {
                    router.push('/forum');
                    setMobileNavOpen(false);
                  }}
                >
                  论坛
                </Button>
                <Button
                  size="sm"
                  variant={pathname.startsWith('/downloads') ? 'primary' : 'secondary'}
                  onPress={() => {
                    router.push('/downloads');
                    setMobileNavOpen(false);
                  }}
                >
                  下载区
                </Button>
                {staff ? (
                  <Button
                    size="sm"
                    variant={pathname.startsWith('/admin') ? 'primary' : 'secondary'}
                    onPress={() => {
                      router.push('/admin');
                      setMobileNavOpen(false);
                    }}
                  >
                    管理
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant={auth ? (pathname.startsWith('/dashboard') ? 'primary' : 'secondary') : 'secondary'}
                    onPress={() => {
                      router.push(auth ? '/dashboard' : '/login');
                      setMobileNavOpen(false);
                    }}
                  >
                    {auth ? '控制台' : '登录'}
                  </Button>
                )}
              </div>
              <Separator />
              {renderSidebar(() => setMobileNavOpen(false))}
            </Drawer.Body>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>

      {/* 全站分组搜索 Modal */}
      <Modal.Backdrop isOpen={searchOpen} onOpenChange={setSearchOpen}>
        <Modal.Container placement="top" size="lg">
          <Modal.Dialog className="mt-10 sm:max-w-2xl">
            <Modal.CloseTrigger />
            <Modal.Header className="pb-2">
              <Modal.Heading className="text-base">全站搜索</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-4 pb-5">
              <SearchField
                aria-label="搜索论坛、下载资源与用户"
                autoFocus
                fullWidth
                variant="secondary"
                value={searchQuery}
                onChange={setSearchQuery}
              >
                <SearchField.Group>
                  <SearchField.SearchIcon />
                  <SearchField.Input placeholder="输入关键词搜索帖子、下载目录或成员…" />
                  <SearchField.ClearButton />
                </SearchField.Group>
              </SearchField>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: '全部' },
                  { id: 'forum', label: '论坛主题' },
                  { id: 'downloads', label: '下载目录' },
                  { id: 'users', label: '成员' },
                ].map((item) => (
                  <Button
                    key={item.id}
                    size="sm"
                    variant={searchScope === item.id ? 'secondary' : 'ghost'}
                    onPress={() => setSearchScope(item.id as typeof searchScope)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>

              <div className="flex max-h-96 flex-col gap-5 overflow-y-auto pe-1">
                {searchLoading ? (
                  <div className="flex justify-center py-8">
                    <Spinner size="sm" />
                  </div>
                ) : !searchQuery.trim() ? (
                  <p className="py-6 text-center text-xs text-muted">
                    输入关键词开始检索（支持按论坛版块、下载目录与用户分组）。
                  </p>
                ) : searchResults &&
                  searchResults.forum.length === 0 &&
                  searchResults.downloads.length === 0 &&
                  searchResults.users.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted">未找到匹配结果</p>
                ) : (
                  <>
                    {searchResults && searchResults.forum.length > 0 ? (
                      <div className="flex flex-col gap-2">
                        <p className="text-xs font-medium text-muted">论坛主题（按版块分组）</p>
                        <div className="divide-y divide-separator border-y border-separator">
                          {searchResults.forum.map((group) => (
                            <div key={group.boardId} className="py-2.5">
                              <p className="px-2 pb-1 text-xs font-semibold text-accent">
                                {group.boardName}
                              </p>
                              <div className="flex flex-col gap-0.5">
                                {group.topics.map((topic) => (
                                  <button
                                    key={topic.id}
                                    type="button"
                                    onClick={() => {
                                      setSearchOpen(false);
                                      router.push(`/forum/${group.boardSlug}/${topic.id}`);
                                    }}
                                    className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface-secondary"
                                  >
                                    <span className="truncate font-medium">{topic.title}</span>
                                    <span className="shrink-0 text-xs text-muted">
                                      {formatRelativeTime(topic.createdAt)}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {searchResults && searchResults.downloads.length > 0 ? (
                      <div className="flex flex-col gap-2">
                        <p className="text-xs font-medium text-muted">下载目录</p>
                        <div className="divide-y divide-separator border-y border-separator">
                          {searchResults.downloads.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                router.push(`/downloads/card/${item.id}`);
                              }}
                              className="flex w-full cursor-pointer items-center justify-between gap-3 px-2 py-2 text-left transition-colors hover:bg-surface-secondary"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium">{item.title}</span>
                                {item.subtitle ? (
                                  <span className="block truncate text-xs text-muted">{item.subtitle}</span>
                                ) : null}
                              </span>
                              <Download className="size-4 shrink-0 text-muted" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {searchResults && searchResults.users.length > 0 ? (
                      <div className="flex flex-col gap-2">
                        <p className="text-xs font-medium text-muted">成员</p>
                        <div className="divide-y divide-separator border-y border-separator">
                          {searchResults.users.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                router.push(`/users/${encodeURIComponent(u.username)}`);
                              }}
                              className="flex w-full cursor-pointer items-center justify-between gap-3 px-2 py-2 text-left transition-colors hover:bg-surface-secondary"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <UserAvatar
                                  name={u.displayName}
                                  avatarPath={u.avatarPath}
                                  role={u.role}
                                  size="sm"
                                />
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-medium">
                                    {u.displayName}
                                  </span>
                                  <span className="block truncate text-xs text-muted">
                                    @{u.username}
                                  </span>
                                </span>
                              </span>
                              <UserBadgeChips role={u.role} level={u.level} />
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </div>
  );
}
