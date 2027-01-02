'use client';

import { allowedChildCardVisibilities, CARD_VISIBILITIES, type CardVisibility } from '@ycomm/config';
import { useDeferredValue, useEffect, useState } from 'react';
import {
  Button,
  Chip,
  ComboBox,
  Description,
  Input,
  Label,
  Link,
  ListBox,
  Modal,
  SearchField,
  Select,
  Separator,
  Spinner,
  Switch,
  Table,
  TextField,
  toast,
} from '@heroui/react';
import { Check, LockKeyhole, Plus, Trash2, X } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import { VISIBILITY_LABELS } from '../../lib/constants';
import { notifyReviewSubmitted } from '../../lib/review-toast';
import { formatDateTime } from '../../lib/format';
import type { AdminCardItem, AdminResourceItem } from '../../lib/types';
import { useApp } from '../AppProviders';

const ROOT_CARD_KEY = '__root__';
const CARD_VISIBILITY_LABELS: Record<string, string> = { ...VISIBILITY_LABELS, staff: '仅管理' };

const CARD_EDIT_LABELS: Record<string, string> = {
  parentId: '父容器', title: '标题', subtitle: '副标题', subtitleUrl: '副标题链接', kind: '类型',
  redirectUrl: '下载链接', redirectProxy: '代理下载', oneTimeLinkEnabled: '一次性链接',
  visibility: '可见度', w: '宽度', h: '高度', position: '位置',
};

export function CardsResourcesPanel() {
  const { auth } = useApp();
  const isOwner = auth?.user.role === 'owner';

  const [cards, setCards] = useState<AdminCardItem[]>([]);
  const [cardQuery, setCardQuery] = useState('');
  const [resources, setResources] = useState<AdminResourceItem[]>([]);
  const [resourceStatus, setResourceStatus] = useState('all');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [reviewing, setReviewing] = useState<AdminCardItem | null>(null);
  const [deciding, setDeciding] = useState(false);
  const [editing, setEditing] = useState<AdminCardItem | null>(null);
  const [parentId, setParentId] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [kind, setKind] = useState<'container' | 'redirect' | 'resources'>('container');
  const [redirectUrl, setRedirectUrl] = useState('');
  const [redirectProxy, setRedirectProxy] = useState(true);
  const [oneTimeLinkEnabled, setOneTimeLinkEnabled] = useState(false);
  const [visibility, setVisibility] = useState<CardVisibility>('public');
  const [saving, setSaving] = useState(false);

  const normalizedCardQuery = useDeferredValue(cardQuery).trim().toLowerCase();
  const visibleCards = normalizedCardQuery
    ? cards.filter((card) => card.title.toLowerCase().includes(normalizedCardQuery))
    : cards;
  const selectedParent = cards.find((card) => card.id === parentId);
  const allowedVisibilities = allowedChildCardVisibilities(editing ? null : selectedParent?.visibility ?? null);
  const disabledVisibilities = CARD_VISIBILITIES.filter((option) => !allowedVisibilities.includes(option));

  const selectParent = (nextParentId: string) => {
    setParentId(nextParentId);
    if (editing) return;
    const parent = cards.find((card) => card.id === nextParentId);
    const allowed = allowedChildCardVisibilities(parent?.visibility ?? null);
    setVisibility((current) => allowed.includes(current) ? current : allowed[0] ?? current);
  };

  const loadCards = async () => {
    const res = await apiFetch<{ cards: AdminCardItem[] }>('/api/admin/cards');
    setCards((res.cards ?? []).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.position - b.position));
  };

  const loadResources = async (status = resourceStatus) => {
    const query = status === 'all' ? '?limit=30' : `?status=${encodeURIComponent(status)}&limit=30`;
    const res = await apiFetch<{ resources: AdminResourceItem[] }>(`/api/admin/resources${query}`);
    setResources(res.resources ?? []);
  };

  useEffect(() => {
    void Promise.all([loadCards(), loadResources('all')])
      .catch((err) => toast.danger(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const openCreate = () => {
    setEditing(null);
    setParentId('');
    setTitle('');
    setSubtitle('');
    setKind('container');
    setRedirectUrl('');
    setRedirectProxy(true);
    setOneTimeLinkEnabled(false);
    setVisibility('public');
    setModalOpen(true);
  };

  const openEdit = (card: AdminCardItem) => {
    setEditing(card);
    setParentId(card.parentId ?? '');
    setTitle(card.title);
    setSubtitle(card.subtitle);
    setKind(card.kind);
    setRedirectUrl(card.redirectUrl ?? '');
    setRedirectProxy(card.redirectProxy);
    setOneTimeLinkEnabled(card.oneTimeLinkEnabled);
    setVisibility(card.visibility);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!allowedVisibilities.includes(visibility)) {
      toast.warning('请选择不低于父容器的可见度');
      return;
    }
    if (!title.trim()) {
      toast.warning('请填写卡片标题');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        parentId: parentId || null,
        title: title.trim(),
        subtitle: subtitle.trim(),
        kind,
        redirectUrl: kind === 'redirect' ? redirectUrl.trim() || null : null,
        redirectProxy,
        oneTimeLinkEnabled,
        visibility,
      };
      if (editing) {
        await apiFetch(`/api/admin/cards/${editing.id}`, { method: 'PATCH', body: payload });
        if (isOwner) toast.success('目录条目已更新');
        else notifyReviewSubmitted();
      } else {
        await apiFetch('/api/admin/cards', { method: 'POST', body: payload });
        if (isOwner) toast.success('目录条目已创建');
        else notifyReviewSubmitted();
      }
      setModalOpen(false);
      await loadCards();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async (cardId: string, decision: 'approve' | 'reject') => {
    setDeciding(true);
    try {
      await apiFetch(`/api/admin/cards/${cardId}/review`, {
        method: 'POST',
        body: { decision },
      });
      toast.success(decision === 'approve' ? '已审核通过' : '已驳回');
      setReviewing(null);
      await loadCards();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setDeciding(false);
    }
  };

  const handleDelete = async (cardId: string) => {
    try {
      await apiFetch(`/api/admin/cards/${cardId}`, { method: 'DELETE' });
      toast.success('已删除目录条目');
      await loadCards();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner size="sm" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-separator pb-3">
          <h2 className="text-sm font-semibold">下载目录</h2>
          <Button size="sm" variant="primary" onPress={openCreate}>
            <Plus className="size-3.5" />
            新建条目
          </Button>
        </div>

        <SearchField
          aria-label="搜索下载卡片"
          className="w-full sm:max-w-xs"
          variant="secondary"
          value={cardQuery}
          onChange={setCardQuery}
        >
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="按卡片标题搜索…" />
            <SearchField.ClearButton aria-label="清除搜索" />
          </SearchField.Group>
        </SearchField>

        <Table variant="secondary">
          <Table.ScrollContainer>
            <Table.Content aria-label="下载目录条目">
              <Table.Header>
                <Table.Column isRowHeader>标题</Table.Column>
                <Table.Column>类型</Table.Column>
                <Table.Column>可见度</Table.Column>
                <Table.Column>审核状态</Table.Column>
                <Table.Column>排序</Table.Column>
                <Table.Column>创建时间</Table.Column>
                <Table.Column className="text-right">操作</Table.Column>
              </Table.Header>
              <Table.Body renderEmptyState={() => (
                <div className="px-4 py-6 text-center text-sm text-muted">
                  {normalizedCardQuery ? '没有匹配的卡片' : '暂无下载卡片'}
                </div>
              )}>
                {visibleCards.map((card) => (
                  <Table.Row key={card.id}>
                    <Table.Cell>
                      <div>
                        <p className="text-sm font-medium">{card.title}</p>
                        <p className="text-xs text-muted">
                          {card.parentId ? `父级: ${card.parentId.slice(0, 8)}…` : '根目录'}
                          {card.subtitle ? ` · ${card.subtitle}` : ''}
                        </p>
                      </div>
                    </Table.Cell>
                    <Table.Cell><Chip size="sm" variant="tertiary">{card.kind}</Chip></Table.Cell>
                    <Table.Cell>
                      <Chip size="sm" variant="soft">
                        {CARD_VISIBILITY_LABELS[card.visibility] ?? card.visibility}
                      </Chip>
                    </Table.Cell>
                    <Table.Cell>
                      <Chip
                        size="sm"
                        variant="soft"
                        color={card.status === 'approved' ? 'success' : card.status === 'pending' ? 'warning' : 'danger'}
                      >
                        {card.pendingEdit ? '修改待审核' : card.status}
                      </Chip>
                    </Table.Cell>
                    <Table.Cell className="tabular-nums text-xs">{card.position}</Table.Cell>
                    <Table.Cell className="whitespace-nowrap text-xs text-muted tabular-nums">
                      <CardCreationTime createdAt={card.createdAt} />
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        {isOwner && card.pendingEdit ? (
                          <Button size="sm" variant="primary" onPress={() => setReviewing(card)}>审核修改</Button>
                        ) : isOwner && card.status === 'pending' ? (
                          <>
                            <Button isIconOnly size="sm" variant="ghost" className="text-success" aria-label="通过" isDisabled={deciding} onPress={() => void handleReview(card.id, 'approve')}>
                              <Check className="size-3.5" />
                            </Button>
                            <Button isIconOnly size="sm" variant="ghost" className="text-danger" aria-label="驳回" isDisabled={deciding} onPress={() => void handleReview(card.id, 'reject')}>
                              <X className="size-3.5" />
                            </Button>
                          </>
                        ) : null}
                        <CardDetailsLink cardId={card.id} label="详情" />
                        <Button size="sm" variant="secondary" isDisabled={!isOwner && Boolean(card.pendingEdit)} onPress={() => openEdit(card)}>编辑</Button>
                        <Button isIconOnly size="sm" variant="ghost" className="text-danger" aria-label="删除" onPress={() => void handleDelete(card.id)}>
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
      </section>

      <Separator />

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">托管资源清单</h2>
          <div className="flex gap-1.5">
            {['all', 'published', 'pending_review', 'draft', 'archived'].map((s) => (
              <Button
                key={s}
                size="sm"
                variant={resourceStatus === s ? 'secondary' : 'ghost'}
                onPress={() => {
                  setResourceStatus(s);
                  void loadResources(s);
                }}
              >
                {s === 'all' ? '全部' : s}
              </Button>
            ))}
          </div>
        </div>

        <Table variant="secondary">
          <Table.ScrollContainer>
            <Table.Content aria-label="下载资源列表">
              <Table.Header>
                <Table.Column isRowHeader>标题</Table.Column>
                <Table.Column>版本</Table.Column>
                <Table.Column>来源</Table.Column>
                <Table.Column>状态</Table.Column>
                <Table.Column>下载数</Table.Column>
                <Table.Column>创建时间</Table.Column>
              </Table.Header>
              <Table.Body>
                {resources.map((r) => (
                  <Table.Row key={r.id}>
                    <Table.Cell className="font-medium text-sm">{r.title}</Table.Cell>
                    <Table.Cell className="text-xs text-muted">{r.versionLabel || '—'}</Table.Cell>
                    <Table.Cell><Chip size="sm" variant="tertiary">{r.sourceType}</Chip></Table.Cell>
                    <Table.Cell><Chip size="sm" variant="soft">{r.status}</Chip></Table.Cell>
                    <Table.Cell className="tabular-nums text-xs">{r.downloadCount}</Table.Cell>
                    <Table.Cell className="text-xs text-muted">{formatDateTime(r.createdAt, false)}</Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>
      </section>

      <Modal.Backdrop isOpen={Boolean(reviewing)} onOpenChange={(open) => { if (!open) setReviewing(null); }}>
        <Modal.Container size="md">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header><Modal.Heading>审核卡片修改：{reviewing?.title}</Modal.Heading></Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">审核通过后才会应用以下修改。</p>
              <dl className="grid grid-cols-1 gap-2 py-3 text-sm">
                {reviewing && Object.entries(reviewing.pendingEdit ?? {})
                  .filter(([key, value]) => reviewing[key as keyof AdminCardItem] !== value)
                  .map(([key, value]) => (
                    <div key={key} className="min-w-0 rounded-md border border-separator px-3 py-2">
                      <dt className="font-medium">{CARD_EDIT_LABELS[key] ?? key}</dt>
                      <dd className="break-all text-muted">{value === null ? '清空' : typeof value === 'boolean' ? (value ? '开启' : '关闭') : String(value)}</dd>
                    </div>
                  ))}
              </dl>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" isDisabled={deciding} onPress={() => reviewing && void handleReview(reviewing.id, 'reject')}>驳回</Button>
              <Button variant="primary" isDisabled={deciding} onPress={() => reviewing && void handleReview(reviewing.id, 'approve')}>通过并应用</Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      <Modal.Backdrop isOpen={modalOpen} onOpenChange={setModalOpen}>
        <Modal.Container size="md">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>{editing ? `编辑：${editing.title}` : '新建下载目录条目'}</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-4">
              <TextField fullWidth>
                <Label>标题</Label>
                <Input variant="secondary" value={title} onChange={(e) => setTitle(e.target.value)} />
              </TextField>
              <TextField fullWidth>
                <Label>副标题 / 简介</Label>
                <Input variant="secondary" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
              </TextField>
              <ComboBox
                fullWidth
                selectedKey={parentId || ROOT_CARD_KEY}
                onSelectionChange={(key) => {
                  if (typeof key === 'string') selectParent(key === ROOT_CARD_KEY ? '' : key);
                }}
              >
                <Label>父容器</Label>
                <ComboBox.InputGroup>
                  <Input placeholder="搜索容器名称" />
                  <ComboBox.Trigger />
                </ComboBox.InputGroup>
                <ComboBox.Popover>
                  <ListBox renderEmptyState={() => '没有匹配的容器'}>
                    <ListBox.Item id={ROOT_CARD_KEY} textValue="根目录">
                      根目录<ListBox.ItemIndicator />
                    </ListBox.Item>
                    {cards
                      .filter((card) => card.id !== editing?.id && (editing || card.kind === 'container'))
                      .map((card) => (
                        <ListBox.Item key={card.id} id={card.id} textValue={card.title}>
                          <Label className="min-w-0 truncate">{card.title}</Label>
                          <Description className="flex flex-wrap gap-x-2">
                            <span>{CARD_VISIBILITY_LABELS[card.visibility]}</span>
                            <span>创建于 <CardCreationTime createdAt={card.createdAt} /></span>
                          </Description>
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      ))}
                  </ListBox>
                </ComboBox.Popover>
              </ComboBox>
              {selectedParent ? (
                <div>
                  <CardDetailsLink cardId={selectedParent.id} label="查看父卡片详情" />
                </div>
              ) : null}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  fullWidth
                  selectedKey={kind}
                  onSelectionChange={(k) => setKind(String(k) as typeof kind)}
                >
                  <Label>类型</Label>
                  <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item id="container" textValue="目录容器">目录容器 (container)<ListBox.ItemIndicator /></ListBox.Item>
                      <ListBox.Item id="redirect" textValue="跳转下载">跳转下载 (redirect)<ListBox.ItemIndicator /></ListBox.Item>
                      <ListBox.Item id="resources" textValue="资源库入口">资源库入口 (resources)<ListBox.ItemIndicator /></ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>
                <Select
                  fullWidth
                  selectedKey={allowedVisibilities.includes(visibility) ? visibility : null}
                  placeholder="无可用权限"
                  disabledKeys={disabledVisibilities}
                  onSelectionChange={(key) => {
                    const option = allowedVisibilities.find((item) => item === key);
                    if (option) setVisibility(option);
                  }}
                >
                  <Label>可见度</Label>
                  <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {CARD_VISIBILITIES.map((option) => (
                        <ListBox.Item key={option} id={option} textValue={CARD_VISIBILITY_LABELS[option]}>
                          {CARD_VISIBILITY_LABELS[option]}
                          {disabledVisibilities.includes(option) ? (
                            <LockKeyhole aria-hidden="true" className="ms-auto size-3.5" />
                          ) : <ListBox.ItemIndicator />}
                        </ListBox.Item>
                      ))}
                    </ListBox>
                  </Select.Popover>
                  {!editing && selectedParent ? (
                    <Description aria-live="polite">
                      {allowedVisibilities.length > 0
                        ? `父容器：${CARD_VISIBILITY_LABELS[selectedParent.visibility]}。新卡片可见度必须大于等于父容器。`
                        : '没有可用的可见度。'}
                    </Description>
                  ) : null}
                </Select>
              </div>
              {kind === 'redirect' ? (
                <>
                  <TextField fullWidth>
                    <Label>跳转目标地址</Label>
                    <Input
                      variant="secondary"
                      value={redirectUrl}
                      onChange={(e) => setRedirectUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </TextField>
                  <Switch isSelected={redirectProxy} onChange={setRedirectProxy}>
                    <Switch.Content>
                      <Switch.Control><Switch.Thumb /></Switch.Control>
                      <Label className="text-sm">使用服务器流式代理（隐藏源站地址）</Label>
                    </Switch.Content>
                  </Switch>
                  <Switch isSelected={oneTimeLinkEnabled} onChange={setOneTimeLinkEnabled}>
                    <Switch.Content>
                      <Switch.Control><Switch.Thumb /></Switch.Control>
                      <Label className="text-sm">允许生成一次性下载链接</Label>
                    </Switch.Content>
                  </Switch>
                </>
              ) : null}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onPress={() => setModalOpen(false)}>取消</Button>
              <Button variant="primary" isDisabled={saving || !allowedVisibilities.includes(visibility)} onPress={() => void handleSave()}>
                {saving ? '保存中…' : '保存'}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </div>
  );
}

function CardDetailsLink({ cardId, label }: { cardId: string; label: string }) {
  return (
    <Link
      className="whitespace-nowrap text-sm"
      href={`/downloads/card/${cardId}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      {label}
      <span className="sr-only">（在新标签页打开）</span>
      <Link.Icon />
    </Link>
  );
}

function CardCreationTime({ createdAt }: { createdAt: string }) {
  const label = formatDateTime(createdAt);
  return label ? <time dateTime={createdAt}>{label}</time> : '—';
}
