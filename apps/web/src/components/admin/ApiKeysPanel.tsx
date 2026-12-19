'use client';

import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Chip,
  Input,
  Label,
  Modal,
  Spinner,
  Switch,
  Table,
  TextField,
  toast,
} from '@heroui/react';
import { Copy, Plus } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import { formatDateTime } from '../../lib/format';
import type { AdminApiKeyItem, CreatedApiKeyItem } from '../../lib/types';

export function ApiKeysPanel() {
  const [keys, setKeys] = useState<AdminApiKeyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [readOnly, setReadOnly] = useState(true);
  const [expiresInDays, setExpiresInDays] = useState('90');
  const [creating, setCreating] = useState(false);

  const [revealedKey, setRevealedKey] = useState<CreatedApiKeyItem | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ keys: AdminApiKeyItem[] }>('/api/admin/api-keys');
      setKeys(res.keys ?? []);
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
      toast.warning('请填写密钥名称');
      return;
    }
    setCreating(true);
    try {
      const res = await apiFetch<{ apiKey: CreatedApiKeyItem }>('/api/admin/api-keys', {
        method: 'POST',
        body: {
          name: name.trim(),
          readOnly,
          expiresInDays: Math.max(0, Number.parseInt(expiresInDays, 10) || 0),
        },
      });
      setName('');
      setRevealedKey(res.apiKey);
      toast.success('API 密钥已创建，请立即保存明文');
      await load();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await apiFetch(`/api/admin/api-keys/${id}`, { method: 'DELETE' });
      toast.success('密钥已撤销');
      await load();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-separator pb-5">
        <h2 className="text-base font-semibold">开放 API 密钥（仅站长）</h2>
        <p className="mt-1 text-xs text-muted">
          使用 <code>Authorization: Bearer ycomm_...</code> 调用接口。明文仅在创建时展示一次。
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <TextField className="w-56">
            <Label>密钥名称</Label>
            <Input
              variant="secondary"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="如：CI 同步脚本"
            />
          </TextField>
          <TextField className="w-32">
            <Label>有效期（天，0=永久）</Label>
            <Input
              type="number"
              variant="secondary"
              min={0}
              max={3650}
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
            />
          </TextField>
          <div className="pb-2">
            <Switch isSelected={readOnly} onChange={setReadOnly}>
              <Switch.Content>
                <Switch.Control><Switch.Thumb /></Switch.Control>
                <Label className="text-sm">仅只读</Label>
              </Switch.Content>
            </Switch>
          </div>
          <Button variant="primary" size="sm" isDisabled={creating} onPress={() => void handleCreate()}>
            <Plus className="size-3.5" />
            创建密钥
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
            <Table.Content aria-label="API 密钥列表">
              <Table.Header>
                <Table.Column isRowHeader>名称</Table.Column>
                <Table.Column>前缀</Table.Column>
                <Table.Column>权限</Table.Column>
                <Table.Column>状态</Table.Column>
                <Table.Column>最近使用</Table.Column>
                <Table.Column className="text-right">操作</Table.Column>
              </Table.Header>
              <Table.Body>
                {keys.map((k) => (
                  <Table.Row key={k.id}>
                    <Table.Cell className="text-sm font-medium">{k.name}</Table.Cell>
                    <Table.Cell>
                      <code className="text-xs text-muted">{k.prefix}…</code>
                    </Table.Cell>
                    <Table.Cell>
                      <Chip size="sm" variant="tertiary" color={k.readOnly ? 'default' : 'warning'}>
                        {k.readOnly ? '只读' : '读写'}
                      </Chip>
                    </Table.Cell>
                    <Table.Cell>
                      <Chip size="sm" variant="soft" color={k.revokedAt ? 'danger' : 'success'}>
                        {k.revokedAt ? '已撤销' : '有效'}
                      </Chip>
                    </Table.Cell>
                    <Table.Cell className="text-xs text-muted">
                      {k.lastUsedAt ? formatDateTime(k.lastUsedAt) : '从未使用'}
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      {!k.revokedAt ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger"
                          onPress={() => void handleRevoke(k.id)}
                        >
                          撤销
                        </Button>
                      ) : null}
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>
      )}

      <Modal.Backdrop isOpen={revealedKey !== null} onOpenChange={(open) => { if (!open) setRevealedKey(null); }}>
        <Modal.Container size="md">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>请立即保存 API 密钥明文</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-3">
              <Alert status="warning" className="rounded-xl shadow-none">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description>关闭此弹窗后无法再次查看完整密钥，请妥善保管。</Alert.Description>
                </Alert.Content>
              </Alert>
              <code className="break-all rounded-xl bg-surface-secondary p-3 text-xs font-semibold">
                {revealedKey?.key}
              </code>
            </Modal.Body>
            <Modal.Footer>
              <Button
                variant="secondary"
                onPress={() => {
                  if (revealedKey?.key) {
                    void navigator.clipboard?.writeText(revealedKey.key);
                    toast.success('已复制密钥');
                  }
                }}
              >
                <Copy className="size-3.5" />
                复制
              </Button>
              <Button variant="primary" onPress={() => setRevealedKey(null)}>
                我已保存
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </div>
  );
}
