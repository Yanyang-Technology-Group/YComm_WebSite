'use client';

import { useEffect, useState } from 'react';
import {
  Button,
  Chip,
  Input,
  Label,
  Modal,
  Spinner,
  Table,
  TextField,
  toast,
} from '@heroui/react';
import { Plus, Trash2 } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import { formatDateTime } from '../../lib/format';
import type { AdminInviteItem, AdminInviteUseItem } from '../../lib/types';

export function InvitesPanel() {
  const [invites, setInvites] = useState<AdminInviteItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [maxUses, setMaxUses] = useState('1');
  const [creating, setCreating] = useState(false);

  const [usesOpen, setUsesOpen] = useState(false);
  const [usesLoading, setUsesLoading] = useState(false);
  const [activeInvite, setActiveInvite] = useState<AdminInviteItem | null>(null);
  const [uses, setUses] = useState<AdminInviteUseItem[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ inviteCodes: AdminInviteItem[] }>('/api/admin/invites');
      setInvites(res.inviteCodes ?? []);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async () => {
    if (!name.trim()) {
      toast.warning('请填写注册码备注名称');
      return;
    }
    setCreating(true);
    try {
      await apiFetch('/api/admin/invites', {
        method: 'POST',
        body: {
          name: name.trim(),
          ...(code.trim() ? { code: code.trim() } : {}),
          maxUses: Math.max(1, Number.parseInt(maxUses, 10) || 1),
        },
      });
      setName('');
      setCode('');
      setMaxUses('1');
      toast.success('注册码已创建');
      await load();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleBumpMaxUses = async (item: AdminInviteItem) => {
    const next = (item.maxUses ?? item.usedCount) + 1;
    try {
      await apiFetch(`/api/admin/invites/${item.id}`, {
        method: 'PATCH',
        body: { maxUses: next },
      });
      toast.success(`已将上限调整为 ${next}`);
      await load();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/admin/invites/${id}`, { method: 'DELETE' });
      toast.success('注册码已删除');
      await load();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  const openUses = async (item: AdminInviteItem) => {
    setActiveInvite(item);
    setUsesOpen(true);
    setUsesLoading(true);
    try {
      const res = await apiFetch<{ users: AdminInviteUseItem[] }>(
        `/api/admin/invites/${item.id}/uses`,
      );
      setUses(res.users ?? []);
    } catch (err) {
      toast.danger(getErrorMessage(err));
      setUses([]);
    } finally {
      setUsesLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-separator pb-5">
        <h2 className="text-base font-semibold">注册码管理</h2>
        <p className="mt-1 text-xs text-muted">
          可留空由系统自动生成 8 位注册码；点击“已用/上限”查看绑定成员明细。
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <TextField className="w-52">
            <Label>备注名称</Label>
            <Input
              variant="secondary"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="如：内测批次 A"
            />
          </TextField>
          <TextField className="w-40">
            <Label>自定义码（可选）</Label>
            <Input
              variant="secondary"
              maxLength={10}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="2–10 位字符"
            />
          </TextField>
          <TextField className="w-28">
            <Label>可用次数</Label>
            <Input
              type="number"
              variant="secondary"
              min={1}
              max={1000}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
            />
          </TextField>
          <Button variant="primary" size="sm" isDisabled={creating} onPress={() => void handleCreate()}>
            <Plus className="size-3.5" />
            生成注册码
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Spinner size="sm" />
        </div>
      ) : (
        <Table variant="secondary">
          <Table.ScrollContainer>
            <Table.Content aria-label="注册码列表">
              <Table.Header>
                <Table.Column isRowHeader>注册码</Table.Column>
                <Table.Column>备注名称</Table.Column>
                <Table.Column>已用 / 上限</Table.Column>
                <Table.Column>创建人</Table.Column>
                <Table.Column>创建时间</Table.Column>
                <Table.Column className="text-right">操作</Table.Column>
              </Table.Header>
              <Table.Body>
                {invites.map((item) => (
                  <Table.Row key={item.id}>
                    <Table.Cell>
                      <code className="rounded bg-surface-secondary px-2 py-0.5 text-xs font-semibold">
                        {item.code}
                      </code>
                    </Table.Cell>
                    <Table.Cell className="text-sm">{item.name || '—'}</Table.Cell>
                    <Table.Cell>
                      <button
                        type="button"
                        onClick={() => void openUses(item)}
                        className="cursor-pointer text-xs font-medium text-accent hover:underline tabular-nums"
                      >
                        {item.usedCount} / {item.maxUses ?? '∞'}
                      </button>
                    </Table.Cell>
                    <Table.Cell className="text-xs text-muted">
                      {item.createdByUsername || '—'}
                    </Table.Cell>
                    <Table.Cell className="text-xs text-muted">
                      {formatDateTime(item.createdAt, false)}
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button size="sm" variant="secondary" onPress={() => void handleBumpMaxUses(item)}>
                          名额 +1
                        </Button>
                        <Button
                          isIconOnly
                          size="sm"
                          variant="ghost"
                          className="text-danger"
                          aria-label="删除注册码"
                          onPress={() => void handleDelete(item.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>
      )}

      <Modal.Backdrop isOpen={usesOpen} onOpenChange={setUsesOpen}>
        <Modal.Container size="md">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>
                绑定记录：{activeInvite?.code}
              </Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              {usesLoading ? (
                <div className="flex justify-center py-6"><Spinner size="sm" /></div>
              ) : uses.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">暂无成员使用该注册码</p>
              ) : (
                <div className="divide-y divide-separator border-y border-separator">
                  {uses.map((u) => (
                    <div key={u.userId} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <span className="font-medium">{u.displayName}</span>
                        <span className="ml-2 text-xs text-muted">@{u.username}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Chip size="sm" variant="tertiary">{u.state}</Chip>
                        <span className="text-xs text-muted">
                          {u.usedAt ? formatDateTime(u.usedAt, false) : '—'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </div>
  );
}
