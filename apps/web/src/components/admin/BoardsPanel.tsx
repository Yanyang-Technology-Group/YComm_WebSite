'use client';

import { useEffect, useState } from 'react';
import {
  Button,
  Chip,
  Input,
  Label,
  ListBox,
  Modal,
  Select,
  Spinner,
  Table,
  TextField,
  toast,
} from '@heroui/react';
import { Plus } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import { VISIBILITY_LABELS } from '../../lib/constants';
import type { AdminBoardItem } from '../../lib/types';

export function BoardsPanel() {
  const [boards, setBoards] = useState<AdminBoardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminBoardItem | null>(null);

  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('10');
  const [visibility, setVisibility] = useState<'public' | 'login' | 'invite'>('public');
  const [postingPolicy, setPostingPolicy] = useState<'all' | 'staff'>('all');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ boards: AdminBoardItem[] }>('/api/admin/boards');
      setBoards(res.boards ?? []);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setSlug('');
    setName('');
    setDescription('');
    setSortOrder('10');
    setVisibility('public');
    setPostingPolicy('all');
    setModalOpen(true);
  };

  const openEdit = (board: AdminBoardItem) => {
    setEditing(board);
    setSlug(board.slug);
    setName(board.name);
    setDescription(board.description);
    setSortOrder(String(board.sortOrder));
    setVisibility(
      board.visibility === 'login' || board.visibility === 'invite' ? board.visibility : 'public',
    );
    setPostingPolicy(board.postingPolicy);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim() || (!editing && !slug.trim())) {
      toast.warning('请填写版块标识与名称');
      return;
    }
    setSaving(true);
    try {
      const orderNum = Number.parseInt(sortOrder, 10) || 10;
      if (editing) {
        await apiFetch(`/api/admin/boards/${editing.id}`, {
          method: 'PATCH',
          body: {
            name: name.trim(),
            description: description.trim(),
            sortOrder: orderNum,
            visibility,
            postingPolicy,
          },
        });
        toast.success('版块已更新');
      } else {
        await apiFetch('/api/admin/boards', {
          method: 'POST',
          body: {
            slug: slug.trim(),
            name: name.trim(),
            description: description.trim(),
            sortOrder: orderNum,
            visibility,
            postingPolicy,
          },
        });
        toast.success('版块已创建');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async (board: AdminBoardItem) => {
    try {
      if (board.archivedAt) {
        await apiFetch(`/api/admin/boards/${board.id}/restore`, { method: 'POST' });
        toast.success('已恢复版块');
      } else {
        await apiFetch(`/api/admin/boards/${board.id}`, { method: 'DELETE' });
        toast.success('已归档版块');
      }
      await load();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-separator pb-3">
        <div>
          <h2 className="text-base font-semibold">论坛版块管理</h2>
          <p className="text-xs text-muted">归档操作为软删除，历史主题与回帖数据保留且可随时恢复。</p>
        </div>
        <Button size="sm" variant="primary" onPress={openCreate}>
          <Plus className="size-3.5" />
          新建版块
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Spinner size="sm" />
        </div>
      ) : (
        <Table variant="secondary">
          <Table.ScrollContainer>
            <Table.Content aria-label="论坛版块列表">
              <Table.Header>
                <Table.Column isRowHeader>版块</Table.Column>
                <Table.Column>可见度</Table.Column>
                <Table.Column>发帖权限</Table.Column>
                <Table.Column>排序</Table.Column>
                <Table.Column>状态</Table.Column>
                <Table.Column className="text-right">操作</Table.Column>
              </Table.Header>
              <Table.Body>
                {boards.map((board) => (
                  <Table.Row key={board.id}>
                    <Table.Cell>
                      <div>
                        <p className="text-sm font-medium">{board.name}</p>
                        <p className="text-xs text-muted font-mono">{board.slug}</p>
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <Chip size="sm" variant="soft">
                        {VISIBILITY_LABELS[board.visibility] ?? board.visibility}
                      </Chip>
                    </Table.Cell>
                    <Table.Cell>
                      <Chip size="sm" variant="tertiary" color={board.postingPolicy === 'staff' ? 'warning' : 'default'}>
                        {board.postingPolicy === 'staff' ? '仅管理' : '全员'}
                      </Chip>
                    </Table.Cell>
                    <Table.Cell className="tabular-nums text-xs">{board.sortOrder}</Table.Cell>
                    <Table.Cell>
                      <Chip size="sm" variant="soft" color={board.archivedAt ? 'danger' : 'success'}>
                        {board.archivedAt ? '已归档' : '正常'}
                      </Chip>
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button size="sm" variant="secondary" onPress={() => openEdit(board)}>
                          编辑
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className={board.archivedAt ? 'text-accent' : 'text-danger'}
                          onPress={() => void handleArchiveToggle(board)}
                        >
                          {board.archivedAt ? '恢复' : '归档'}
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

      <Modal.Backdrop isOpen={modalOpen} onOpenChange={setModalOpen}>
        <Modal.Container size="md">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>{editing ? `编辑版块：${editing.name}` : '新建论坛版块'}</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-4">
              {!editing ? (
                <TextField fullWidth>
                  <Label>URL 标识（slug）</Label>
                  <Input
                    variant="secondary"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="小写字母、数字或连字符，如 tech-chat"
                  />
                </TextField>
              ) : null}
              <TextField fullWidth>
                <Label>版块名称</Label>
                <Input variant="secondary" value={name} onChange={(e) => setName(e.target.value)} />
              </TextField>
              <TextField fullWidth>
                <Label>版块简介</Label>
                <Input
                  variant="secondary"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </TextField>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <TextField fullWidth>
                  <Label>排序权重</Label>
                  <Input
                    type="number"
                    variant="secondary"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                  />
                </TextField>
                <Select
                  fullWidth
                  selectedKey={visibility}
                  onSelectionChange={(k) => setVisibility(String(k) as typeof visibility)}
                >
                  <Label>可见度</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item id="public" textValue="公开">公开<ListBox.ItemIndicator /></ListBox.Item>
                      <ListBox.Item id="login" textValue="需登录">需登录<ListBox.ItemIndicator /></ListBox.Item>
                      <ListBox.Item id="invite" textValue="需注册码">需注册码<ListBox.ItemIndicator /></ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>
                <Select
                  fullWidth
                  selectedKey={postingPolicy}
                  onSelectionChange={(k) => setPostingPolicy(String(k) as typeof postingPolicy)}
                >
                  <Label>发帖权限</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item id="all" textValue="所有人">所有人<ListBox.ItemIndicator /></ListBox.Item>
                      <ListBox.Item id="staff" textValue="仅管理">仅管理员/站长<ListBox.ItemIndicator /></ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>
              </div>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onPress={() => setModalOpen(false)}>取消</Button>
              <Button variant="primary" isDisabled={saving} onPress={() => void handleSave()}>
                {saving ? '保存中…' : '保存'}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </div>
  );
}
