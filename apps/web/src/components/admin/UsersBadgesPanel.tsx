'use client';

import { useEffect, useState } from 'react';
import {
  Button,
  Chip,
  ColorArea,
  ColorField,
  ColorPicker,
  ColorSlider,
  ColorSwatch,
  Input,
  Label,
  ListBox,
  Modal,
  Pagination,
  parseColor,
  SearchField,
  Select,
  Separator,
  Spinner,
  Table,
  TextField,
  toast,
  type ColorValue,
} from '@heroui/react';
import { Plus, Trash2 } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import { DEFAULT_PAGE_SIZE, ROLE_META } from '../../lib/constants';
import { formatDateTime } from '../../lib/format';
import type { AdminUserItem, BadgeItem, UserRole } from '../../lib/types';
import { useApp } from '../AppProviders';
import { CaptchaWidget } from '../CaptchaWidget';
import { UserAvatar } from '../UserIdentity';

function BadgeColorField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: ColorValue;
  onChange: (next: ColorValue) => void;
}) {
  const hex = value.toString('hex').toUpperCase();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="w-fit">
        {label}
      </Label>
      <ColorPicker value={value} onChange={onChange}>
        <ColorPicker.Trigger
          id={id}
          aria-label={`选择${label}（当前 ${hex}）`}
          className="h-10 w-32 justify-start gap-2 rounded-lg border border-separator bg-surface-secondary px-3 text-sm text-foreground hover:bg-surface-tertiary md:h-9"
        >
          <ColorSwatch size="xs" shape="square" />
          <span className="font-mono text-xs uppercase tabular-nums">{hex}</span>
        </ColorPicker.Trigger>
        <ColorPicker.Popover placement="bottom start" className="w-60 p-3">
          <ColorArea colorSpace="hsb" xChannel="saturation" yChannel="brightness">
            <ColorArea.Thumb />
          </ColorArea>
          <ColorSlider channel="hue" colorSpace="hsb">
            <ColorSlider.Track>
              <ColorSlider.Thumb />
            </ColorSlider.Track>
          </ColorSlider>
          <ColorField aria-label={`${label}色值`} fullWidth>
            <ColorField.Group variant="secondary">
              <ColorField.Input />
            </ColorField.Group>
          </ColorField>
        </ColorPicker.Popover>
      </ColorPicker>
    </div>
  );
}

export function UsersBadgesPanel() {
  const { auth } = useApp();
  const isOwner = auth?.user.role === 'owner';

  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);

  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [badgeName, setBadgeName] = useState('');
  const [badgeFrom, setBadgeFrom] = useState<ColorValue>(() => parseColor('#2b7fff').toFormat('hsb'));
  const [badgeTo, setBadgeTo] = useState<ColorValue>(() => parseColor('#12a594').toFormat('hsb'));
  const badgeFromHex = badgeFrom.toString('hex');
  const badgeToHex = badgeTo.toString('hex');
  const [creatingBadge, setCreatingBadge] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [activeUser, setActiveUser] = useState<AdminUserItem | null>(null);
  const [userBadges, setUserBadges] = useState<BadgeItem[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [roleValue, setRoleValue] = useState<UserRole>('member');
  const [sanctionReason, setSanctionReason] = useState('');
  const [sanctionHours, setSanctionHours] = useState('24');
  const [resetPassword, setResetPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [busy, setBusy] = useState(false);

  const loadUsers = async (q = query, nextOffset = offset) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        offset: String(nextOffset),
        limit: String(DEFAULT_PAGE_SIZE),
      });
      if (q.trim()) params.set('q', q.trim());
      const res = await apiFetch<{ users: AdminUserItem[]; total: number }>(
        `/api/admin/users?${params.toString()}`,
      );
      setUsers(res.users ?? []);
      setTotal(res.total ?? 0);
      setOffset(nextOffset);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const loadBadges = async () => {
    try {
      const res = await apiFetch<{ badges: BadgeItem[] }>('/api/admin/badges');
      setBadges(res.badges ?? []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadUsers('', 0);
    void loadBadges();
  }, []);

  const openUserDetail = async (userId: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setSanctionReason('');
    setResetPassword('');
    setCaptchaToken('');
    try {
      const [userRes, badgeRes] = await Promise.all([
        apiFetch<{ user: AdminUserItem }>(`/api/admin/users/${userId}`),
        apiFetch<{ badges: BadgeItem[] }>(`/api/admin/users/${userId}/badges`),
      ]);
      setActiveUser(userRes.user);
      setRoleValue(userRes.user.role);
      setUserBadges(badgeRes.badges ?? []);
    } catch (err) {
      setDetailOpen(false);
      toast.danger(getErrorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshActiveUser = async (userId: string) => {
    const [userRes, badgeRes] = await Promise.all([
      apiFetch<{ user: AdminUserItem }>(`/api/admin/users/${userId}`),
      apiFetch<{ badges: BadgeItem[] }>(`/api/admin/users/${userId}/badges`),
    ]);
    setActiveUser(userRes.user);
    setRoleValue(userRes.user.role);
    setUserBadges(badgeRes.badges ?? []);
    await loadUsers(query, offset);
  };

  const handleSaveRole = async () => {
    if (!activeUser) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/users/${activeUser.id}/role`, {
        method: 'PATCH',
        body: { role: roleValue },
      });
      toast.success('角色已更新');
      await refreshActiveUser(activeUser.id);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSanction = async (action: 'mute' | 'unmute' | 'ban' | 'unban') => {
    if (!activeUser) return;
    setBusy(true);
    try {
      const hours = Number.parseInt(sanctionHours, 10);
      const until =
        (action === 'mute' || action === 'ban') && Number.isFinite(hours) && hours > 0
          ? new Date(Date.now() + hours * 3600_000).toISOString()
          : null;
      await apiFetch(`/api/admin/users/${activeUser.id}/${action}`, {
        method: 'POST',
        body:
          action === 'mute' || action === 'ban'
            ? { reason: sanctionReason.trim() || undefined, until }
            : {},
      });
      toast.success('处罚状态已更新');
      await refreshActiveUser(activeUser.id);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUnbindInvite = async () => {
    if (!activeUser) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/users/${activeUser.id}/invite-binding`, { method: 'DELETE' });
      toast.success('已解绑注册码并归还名额');
      await refreshActiveUser(activeUser.id);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    if (!activeUser || !resetPassword) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/users/${activeUser.id}/reset-password`, {
        method: 'POST',
        body: { newPassword: resetPassword, ...(captchaToken ? { captchaToken } : {}) },
      });
      setResetPassword('');
      setCaptchaToken('');
      setCaptchaReset((n) => n + 1);
      toast.success('密码已重置，对方全部会话已失效');
    } catch (err) {
      toast.danger(getErrorMessage(err));
      setCaptchaToken('');
      setCaptchaReset((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUserNow = async () => {
    if (!activeUser) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/users/${activeUser.id}/delete`, {
        method: 'POST',
        body: { ...(captchaToken ? { captchaToken } : {}) },
      });
      setDetailOpen(false);
      setActiveUser(null);
      toast.success('账号已立即注销');
      await loadUsers(query, offset);
    } catch (err) {
      toast.danger(getErrorMessage(err));
      setCaptchaToken('');
      setCaptchaReset((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleUserBadge = async (badgeId: string, assigned: boolean) => {
    if (!activeUser) return;
    try {
      const res = await apiFetch<{ badges: BadgeItem[] }>(
        `/api/admin/users/${activeUser.id}/badges/${badgeId}`,
        { method: assigned ? 'DELETE' : 'POST' },
      );
      setUserBadges(res.badges ?? []);
      toast.success(assigned ? '已收回徽章' : '已赋予徽章');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  const handleCreateBadge = async () => {
    if (!badgeName.trim()) {
      toast.warning('请填写徽章名称');
      return;
    }
    setCreatingBadge(true);
    try {
      await apiFetch('/api/admin/badges', {
        method: 'POST',
        body: { name: badgeName.trim(), colorFrom: badgeFromHex, colorTo: badgeToHex },
      });
      setBadgeName('');
      toast.success('徽章已创建');
      await loadBadges();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setCreatingBadge(false);
    }
  };

  const handleDeleteBadge = async (badgeId: string) => {
    try {
      await apiFetch(`/api/admin/badges/${badgeId}`, { method: 'DELETE' });
      toast.success('徽章已删除');
      await loadBadges();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  const page = Math.floor(offset / DEFAULT_PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / DEFAULT_PAGE_SIZE));

  return (
    <div className="flex flex-col gap-8">
      {/* 用户列表 */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs text-muted tabular-nums">共 {total} 位用户</span>
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void loadUsers(query, 0);
            }}
          >
            <SearchField
              aria-label="搜索用户"
              variant="secondary"
              value={query}
              onChange={setQuery}
              className="w-56"
            >
              <SearchField.Group>
                <SearchField.SearchIcon />
                <SearchField.Input placeholder="用户名或邮箱…" />
                <SearchField.ClearButton />
              </SearchField.Group>
            </SearchField>
            <Button type="submit" variant="secondary">
              查询
            </Button>
          </form>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <Spinner size="sm" />
          </div>
        ) : (
          <Table variant="secondary">
            <Table.ScrollContainer>
              <Table.Content aria-label="用户列表">
                <Table.Header>
                  <Table.Column isRowHeader>用户</Table.Column>
                  <Table.Column>角色 / 等级</Table.Column>
                  <Table.Column>状态</Table.Column>
                  <Table.Column>发帖</Table.Column>
                  <Table.Column>注册时间</Table.Column>
                  <Table.Column className="text-right">操作</Table.Column>
                </Table.Header>
                <Table.Body>
                  {users.map((u) => (
                    <Table.Row key={u.id}>
                      <Table.Cell>
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            name={u.displayName}
                            avatarPath={u.avatarPath}
                            role={u.role}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{u.displayName}</p>
                            <p className="truncate text-xs text-muted">
                              @{u.username} · {u.email}
                            </p>
                          </div>
                        </div>
                      </Table.Cell>
                      <Table.Cell>
                        <div className="flex items-center gap-1.5">
                          <Chip size="sm" variant="soft" color={ROLE_META[u.role]?.color ?? 'default'}>
                            {ROLE_META[u.role]?.label ?? u.role}
                          </Chip>
                          <span className="text-xs text-muted tabular-nums">Lv.{u.level}</span>
                        </div>
                      </Table.Cell>
                      <Table.Cell>
                        <Chip
                          size="sm"
                          variant="tertiary"
                          color={u.state === 'banned' ? 'danger' : u.state === 'muted' ? 'warning' : 'default'}
                        >
                          {u.state}
                        </Chip>
                      </Table.Cell>
                      <Table.Cell className="tabular-nums text-xs">{u.postCount}</Table.Cell>
                      <Table.Cell className="text-xs text-muted">
                        {formatDateTime(u.createdAt, false)}
                      </Table.Cell>
                      <Table.Cell className="text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onPress={() => void openUserDetail(u.id)}
                        >
                          管理
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        )}

        {totalPages > 1 ? (
          <div className="flex justify-center">
            <Pagination size="sm">
              <Pagination.Summary>第 {page} / {totalPages} 页</Pagination.Summary>
              <Pagination.Content>
                <Pagination.Item>
                  <Pagination.Previous
                    isDisabled={page <= 1}
                    onPress={() => void loadUsers(query, Math.max(0, (page - 2) * DEFAULT_PAGE_SIZE))}
                  >
                    <Pagination.PreviousIcon />
                    <span>上一页</span>
                  </Pagination.Previous>
                </Pagination.Item>
                <Pagination.Item>
                  <Pagination.Link isActive>{page}</Pagination.Link>
                </Pagination.Item>
                <Pagination.Item>
                  <Pagination.Next
                    isDisabled={page >= totalPages}
                    onPress={() => void loadUsers(query, page * DEFAULT_PAGE_SIZE)}
                  >
                    <span>下一页</span>
                    <Pagination.NextIcon />
                  </Pagination.Next>
                </Pagination.Item>
              </Pagination.Content>
            </Pagination>
          </div>
        ) : null}
      </section>

      <Separator />

      {/* 徽章定义 */}
      <section className="flex flex-col gap-4">
        <h2 className="text-base font-semibold">自定义徽章管理</h2>

        <div className="flex flex-wrap items-end gap-3">
          <TextField className="w-52">
            <Label>徽章名称</Label>
            <Input
              variant="secondary"
              maxLength={20}
              value={badgeName}
              onChange={(e) => setBadgeName(e.target.value)}
              placeholder="如：核心贡献者"
            />
          </TextField>
          <BadgeColorField
            id="badge-color-from"
            label="起始色"
            value={badgeFrom}
            onChange={setBadgeFrom}
          />
          <BadgeColorField
            id="badge-color-to"
            label="结束色"
            value={badgeTo}
            onChange={setBadgeTo}
          />
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-muted">预览</span>
            <div className="flex h-10 items-center md:h-9">
              <Chip
                size="sm"
                variant="primary"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${badgeFromHex}, ${badgeToHex})`,
                  color: '#ffffff',
                }}
              >
                {badgeName.trim() || '预览'}
              </Chip>
            </div>
          </div>
          <Button
            variant="primary"
            isDisabled={creatingBadge}
            onPress={() => void handleCreateBadge()}
          >
            <Plus className="size-4" />
            创建
          </Button>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-separator pt-4">
          {badges.length === 0 ? (
            <p className="text-xs text-muted">暂无徽章定义</p>
          ) : (
            badges.map((badge) => (
              <div
                key={badge.id}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-surface-secondary pl-1.5 pr-1"
              >
                <Chip
                  size="sm"
                  variant="primary"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${badge.colorFrom}, ${badge.colorTo})`,
                    color: '#ffffff',
                  }}
                >
                  {badge.name}
                </Chip>
                <Button
                  isIconOnly
                  size="sm"
                  variant="ghost"
                  className="size-6 min-w-0 text-muted hover:text-danger"
                  aria-label={`删除徽章 ${badge.name}`}
                  onPress={() => void handleDeleteBadge(badge.id)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 用户详情弹窗 */}
      <Modal.Backdrop isOpen={detailOpen} onOpenChange={setDetailOpen}>
        <Modal.Container size="lg">
          <Modal.Dialog className="sm:max-w-2xl">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>
                {activeUser ? `管理用户：${activeUser.displayName}` : '用户详情'}
              </Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-5">
              {detailLoading || !activeUser ? (
                <div className="flex justify-center py-8">
                  <Spinner size="sm" />
                </div>
              ) : (
                <>
                  <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 border-b border-separator pb-4">
                    <div>
                      <dt className="text-muted">用户名</dt>
                      <dd className="mt-0.5 font-medium">@{activeUser.username}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">邮箱</dt>
                      <dd className="mt-0.5 truncate font-medium">{activeUser.email}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">出生日期</dt>
                      <dd className="mt-0.5 font-medium">{activeUser.birthDate || '未登记'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">绑定注册码</dt>
                      <dd className="mt-0.5 flex items-center gap-2 font-medium">
                        <span>{activeUser.inviteCodeUsed || '无'}</span>
                        {activeUser.inviteCodeUsed ? (
                          <button
                            type="button"
                            onClick={() => void handleUnbindInvite()}
                            className="cursor-pointer text-xs font-medium text-danger hover:underline"
                          >
                            解绑
                          </button>
                        ) : null}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">GitHub 绑定</dt>
                      <dd className="mt-0.5 font-medium">{activeUser.githubUsername || '未绑定'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Google 绑定</dt>
                      <dd className="mt-0.5 font-medium">{activeUser.googleLinked ? '已绑定' : '未绑定'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Microsoft 绑定</dt>
                      <dd className="mt-0.5 font-medium">{activeUser.microsoftLinked ? '已绑定' : '未绑定'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">最近活跃</dt>
                      <dd className="mt-0.5 font-medium">{activeUser.lastLoginAt ? formatDateTime(activeUser.lastLoginAt) : '—'}</dd>
                    </div>
                  </dl>

                  {/* 角色与徽章 */}
                  {isOwner ? (
                    <div className="flex flex-wrap items-end gap-3 border-b border-separator pb-4">
                      <Select
                        className="w-44"
                        selectedKey={roleValue}
                        onSelectionChange={(k) => setRoleValue(String(k) as UserRole)}
                      >
                        <Label>账号角色</Label>
                        <Select.Trigger>
                          <Select.Value />
                          <Select.Indicator />
                        </Select.Trigger>
                        <Select.Popover>
                          <ListBox>
                            <ListBox.Item id="member" textValue="成员">成员<ListBox.ItemIndicator /></ListBox.Item>
                            <ListBox.Item id="admin" textValue="管理员">管理员<ListBox.ItemIndicator /></ListBox.Item>
                            <ListBox.Item id="owner" textValue="站长">站长<ListBox.ItemIndicator /></ListBox.Item>
                          </ListBox>
                        </Select.Popover>
                      </Select>
                      <Button variant="primary" isDisabled={busy} onPress={() => void handleSaveRole()}>
                        更新角色
                      </Button>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-2 border-b border-separator pb-4">
                    <p className="text-xs font-medium text-muted">分配徽章（点击切换）</p>
                    <div className="flex flex-wrap gap-2">
                      {badges.length === 0 ? (
                        <span className="text-xs text-muted">请先在下方创建徽章</span>
                      ) : (
                        badges.map((badge) => {
                          const assigned = userBadges.some((b) => b.id === badge.id);
                          return (
                            <Button
                              key={badge.id}
                              size="sm"
                              variant={assigned ? 'primary' : 'outline'}
                              onPress={() => void handleToggleUserBadge(badge.id, assigned)}
                            >
                              {assigned ? '✓ ' : '+ '}{badge.name}
                            </Button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* 禁言与封禁 */}
                  <div className="flex flex-col gap-3 border-b border-separator pb-4">
                    <p className="text-xs font-medium text-muted">禁言与封禁处置</p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <TextField className="sm:col-span-2">
                        <Label>原因</Label>
                        <Input
                          variant="secondary"
                          value={sanctionReason}
                          onChange={(e) => setSanctionReason(e.target.value)}
                          placeholder="可选，将随站内通知发送给对方"
                        />
                      </TextField>
                      <TextField>
                        <Label>时长（小时，0=永久）</Label>
                        <Input
                          type="number"
                          variant="secondary"
                          min={0}
                          value={sanctionHours}
                          onChange={(e) => setSanctionHours(e.target.value)}
                        />
                      </TextField>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" isDisabled={busy} onPress={() => void handleSanction('mute')}>
                        禁言
                      </Button>
                      <Button size="sm" variant="ghost" isDisabled={busy} onPress={() => void handleSanction('unmute')}>
                        解除禁言
                      </Button>
                      <Button size="sm" variant="danger" isDisabled={busy} onPress={() => void handleSanction('ban')}>
                        封禁
                      </Button>
                      <Button size="sm" variant="ghost" isDisabled={busy} onPress={() => void handleSanction('unban')}>
                        解除封禁
                      </Button>
                    </div>
                  </div>

                  {/* 站长敏感操作 */}
                  {isOwner ? (
                    <div className="flex flex-col gap-3">
                      <p className="text-xs font-medium text-danger">站长敏感操作（重置密码 / 立即注销）</p>
                      <CaptchaWidget onTokenChange={setCaptchaToken} resetSignal={captchaReset} />
                      <div className="flex flex-wrap items-end gap-2">
                        <TextField className="w-60">
                          <Label>强制重置新密码</Label>
                          <Input
                            type="password"
                            variant="secondary"
                            value={resetPassword}
                            onChange={(e) => setResetPassword(e.target.value)}
                            placeholder="至少 8 位含大小写"
                          />
                        </TextField>
                        <Button variant="secondary" isDisabled={busy || !resetPassword} onPress={() => void handleResetPassword()}>
                          重置密码
                        </Button>
                        <Button variant="danger" isDisabled={busy} onPress={() => void handleDeleteUserNow()}>
                          立即注销该账号
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </div>
  );
}
