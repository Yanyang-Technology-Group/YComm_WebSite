'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { apiFetch } from '../lib/api';
import { showToast } from '../lib/toast';
import { getSession } from '../lib/session';

interface AdminCard {
  id: string;
  parentId: string | null;
  title: string;
  subtitle: string;
  subtitleUrl: string | null;
  kind: string;
  redirectUrl: string | null;
  redirectProxy: boolean;
  oneTimeLinkEnabled: boolean;
  w: number;
  h: number;
  visibility: string;
  position: number;
  /** pending 待站长审核 / approved 已通过 / rejected 已拒绝。 */
  status: string;
}

interface DragState {
  cardId: string;
  handle: string;
  startX: number;
  startY: number;
  startW: number;
  startH: number;
  /** 拖动过程中的实时尺寸（松手时用它落库）。 */
  w: number;
  h: number;
}

/** 可见度中文标签（与选择框保持一致）。 */
const VISIBILITY_LABELS: Record<string, string> = {
  public: '公开',
  login: '需登录',
  invite: '需注册码',
  staff: '仅管理员',
};

const VISIBILITY_OPTIONS = ['public', 'login', 'invite', 'staff'] as const;

/** 卡片审核状态文案与颜色（复用徽章类）。 */
const STATUS_META: Record<string, { label: string; className: string }> = {
  pending: { label: '待站长审核', className: 'badge-warn' },
  approved: { label: '已通过', className: 'badge-ok' },
  rejected: { label: '已拒绝', className: 'badge-err' },
};

const HANDLES = ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'] as const;
const UNIT_W = 164; // 150px 列宽 + 14px 间距
const UNIT_H = 124; // 110px 行高 + 14px 间距
const KIND_LABELS: Record<string, string> = { container: '容器卡片', redirect: '链接卡片', resources: '资源列表' };

/** 新旧界面共用编辑逻辑，默认使用新版布局。 */
export function CardsPanel() {
  const [editor, setEditor] = useState<'simple' | 'legacy'>('simple');

  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', margin: '0 0 0.75rem' }}>
        <button type="button" className={editor === 'simple' ? 'primary' : undefined} aria-pressed={editor === 'simple'} onClick={() => setEditor('simple')}>
          新版编辑器
        </button>
        <button type="button" className={editor === 'legacy' ? 'primary' : undefined} aria-pressed={editor === 'legacy'} onClick={() => setEditor('legacy')}>
          旧版编辑器
        </button>
      </div>
      <CardsEditor modern={editor === 'simple'} />
    </section>
  );
}

/** 新旧编辑器共用类型与下载设置，开关切换时保留尚未保存的输入。 */
function CardLinkFields({ card }: { card: AdminCard | null }) {
  const [redirect, setRedirect] = useState(card ? card.kind === 'redirect' : true);
  const [contentKind, setContentKind] = useState(card?.kind === 'resources' ? 'resources' : 'container');

  return <div className="cards-link-fields">
    <label className="cards-checkbox"><input type="checkbox" checked={redirect} onChange={(event) => setRedirect(event.target.checked)} />是否重定向链接</label>
    <input type="hidden" name="kind" value={redirect ? 'redirect' : contentKind} />
    <div hidden={!redirect} className="cards-link-settings">
      <label>跳转地址<input name="redirectUrl" type="url" maxLength={2000} required={redirect} disabled={!redirect} defaultValue={card?.redirectUrl ?? ''} placeholder="https://example.com/file.zip" /></label>
      <label className="cards-checkbox"><input type="checkbox" name="redirectProxy" defaultChecked={card?.redirectProxy ?? true} />代理下载，隐藏原始地址</label>
      <label className="cards-checkbox"><input type="checkbox" name="oneTimeLinkEnabled" defaultChecked={card?.oneTimeLinkEnabled ?? false} />显示复制一次性下载链接按钮</label>
      <small className="muted">一次性链接有效期 1 小时，下载无需 Cookie，使用一次后失效。</small>
    </div>
    <div hidden={redirect}>
      <label>卡片内容<select value={contentKind} onChange={(event) => setContentKind(event.target.value)}><option value="container">容器卡片（可添加子卡片）</option><option value="resources">资源列表</option></select></label>
    </div>
  </div>;
}

function CardSettingsForm({ card, parents, newParentId, onParentChange, busy, onSubmit, formRef }: {
  card: AdminCard | null;
  parents: { id: string; label: string }[];
  newParentId: string;
  onParentChange: (parentId: string) => void;
  busy: boolean;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  formRef: React.RefObject<HTMLFormElement | null>;
}) {
  return <form ref={formRef} onSubmit={onSubmit} className="cards-settings-form">
    <fieldset disabled={busy}>
      <label>标题<input name="title" required maxLength={80} defaultValue={card?.title ?? ''} placeholder="例如：常用工具" /></label>
      <label>简介<textarea name="subtitle" rows={3} maxLength={200} defaultValue={card?.subtitle ?? ''} placeholder="支持 Markdown，例如 [官网](https://example.com)" /></label>
      <CardLinkFields card={card} />
      <div className="cards-form-pair">
        <label>可见范围<select name="visibility" defaultValue={card?.visibility ?? 'public'}>{VISIBILITY_OPTIONS.map((value) => <option key={value} value={value}>{VISIBILITY_LABELS[value]}</option>)}</select></label>
        <label>所属卡片<select name="parentId" defaultValue={card?.parentId ?? newParentId} onChange={(event) => { if (!card) onParentChange(event.target.value); }}><option value="">根层（下载区首页）</option>{parents.map((parent) => <option key={parent.id} value={parent.id}>{parent.label}</option>)}</select></label>
      </div>
      {!card && <div className="cards-form-pair"><label>宽度<input name="w" type="number" min={1} max={6} defaultValue={1} required /></label><label>高度<input name="h" type="number" min={1} max={6} defaultValue={1} required /></label></div>}
      <button type="submit" className="primary">{busy ? '正在保存…' : card ? '保存更改' : '创建卡片'}</button>
    </fieldset>
  </form>;
}

function CardsEditor({ modern }: { modern: boolean }) {
  const router = useRouter();
  const [cards, setCards] = useState<AdminCard[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** 新增卡片时默认放进哪张卡片里（点「+ 子卡片」会带过来）。 */
  const [newParentId, setNewParentId] = useState('');
  /** 正在拖拽改尺寸的卡片 id（null = 没在拖）。 */
  const [resizingId, setResizingId] = useState<string | null>(null);
  /** 折叠起来的卡片 id（只影响编辑器里该卡片自身的展示与子层）。 */
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  /** 选中卡片的编辑框是否收缩。 */
  const [editCollapsed, setEditCollapsed] = useState(false);
  /** 顶部「卡片编辑器」整体是否收起。 */
  const [editorCollapsed, setEditorCollapsed] = useState(false);
  const [myRole, setMyRole] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draftKey, setDraftKey] = useState(0);
  const formRef = useRef<HTMLFormElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const titleRef = useRef<HTMLInputElement | null>(null);
  /** 是否首次加载（首载时把手风琴默认收起来，之后刷新不再重置折叠状态）。 */
  const initialLoadRef = useRef(true);

  const selected = cards.find((card) => card.id === selectedId) ?? null;
  const containers = cards.filter((card) => card.kind === 'container');
  const isOwner = myRole === 'owner';

  useEffect(() => {
    void getSession().then((user) => setMyRole(user?.role ?? null));
  }, []);

  /** 某张卡片的全部子孙（用于防止把卡片拖进自己的子卡片里形成环）。 */
  function descendantIds(cardId: string): Set<string> {
    const found = new Set<string>();
    const walk = (id: string) => {
      for (const child of cards.filter((card) => card.parentId === id)) {
        if (found.has(child.id)) continue;
        found.add(child.id);
        walk(child.id);
      }
    };
    walk(cardId);
    return found;
  }

  /** 可以作为父卡片的候选：容器类，且不能是自己或自己的子孙。 */
  function parentCandidates(excludeId?: string): AdminCard[] {
    const blocked = excludeId ? descendantIds(excludeId) : new Set<string>();
    return containers.filter((card) => card.id !== excludeId && !blocked.has(card.id));
  }

  function parentTitle(parentId: string | null): string | null {
    if (!parentId) return null;
    return cards.find((card) => card.id === parentId)?.title ?? null;
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function refresh() {
    try {
      const data = await apiFetch<{ cards: AdminCard[] }>('/api/admin/cards');
      setCards(data.cards);
      setLoadError(null);
      setSelectedId((current) => data.cards.some((card) => card.id === current) ? current : null);
      // 手风琴默认态只在首次加载时生效：所有含子卡片的容器卡片先收起来（同一层最多展开一个）
      if (initialLoadRef.current) {
        initialLoadRef.current = false;
        const parentsWithChildren = new Set<string>(
          data.cards.filter((card) => card.parentId !== null).map((card) => card.parentId as string),
        );
        setCollapsedIds(parentsWithChildren);
      }
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : '无法加载卡片');
    } finally {
      setLoading(false);
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create(event.currentTarget);
  }

  async function create(form: HTMLFormElement) {
    if (busy) return;
    const fd = new FormData(form);
    setBusy(true);
    setMessage(null);
    const kind = String(fd.get('kind') ?? 'container');
    const payload: Record<string, unknown> = {
      title: String(fd.get('title') ?? ''),
      subtitle: String(fd.get('subtitle') ?? ''),
      kind,
      visibility: String(fd.get('visibility') ?? 'public'),
      parentId: newParentId || null,
      redirectUrl: kind === 'redirect' ? String(fd.get('redirectUrl') ?? '') : null,
      redirectProxy: fd.get('redirectProxy') === 'on',
      oneTimeLinkEnabled: fd.get('oneTimeLinkEnabled') === 'on',
      w: Number(fd.get('w') ?? 1),
      h: Number(fd.get('h') ?? 1),
    };
    try {
      const created = await apiFetch<{ card: AdminCard }>('/api/admin/cards', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      form.reset();
      showToast('卡片保存成功');
      setNewParentId('');
      setDraftKey((value) => value + 1);
      await refresh();
      router.refresh();
      setMessage(
        created.card.status === 'pending'
          ? '已创建，站长审核通过后才会出现在下载区'
          : '已创建并通过审核（站长）',
      );
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : '创建失败');
    } finally {
      setBusy(false);
    }
  }

  async function saveSelected(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    if (busy) return;
    const fd = new FormData(event.currentTarget);
    setBusy(true);
    setMessage(null);
    const kind = String(fd.get('kind') ?? 'container');
    try {
      await apiFetch(`/api/admin/cards/${selected.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: String(fd.get('title') ?? ''),
          subtitle: String(fd.get('subtitle') ?? ''),
          kind,
          visibility: String(fd.get('visibility') ?? 'public'),
          // 允许把已有卡片移动到另一张卡片里（真正的「套娃」开关）。
          parentId: fd.get('parentId') ? String(fd.get('parentId')) : null,
          redirectUrl: kind === 'redirect' ? String(fd.get('redirectUrl') ?? '') : null,
          redirectProxy: fd.get('redirectProxy') === 'on',
          oneTimeLinkEnabled: fd.get('oneTimeLinkEnabled') === 'on',
        }),
      });
      await refresh();
      router.refresh();
      showToast('下载设置保存成功');
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : '保存失败');
    } finally {
      setBusy(false);
    }
  }

  async function remove(card: AdminCard) {
    if (busy) return;
    if (!window.confirm(`删除卡片「${card.title}」？其子卡片会一并删除。`)) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/cards/${card.id}`, { method: 'DELETE' });
      setSelectedId(null);
      await refresh();
      router.refresh();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : '删除失败');
    } finally {
      setBusy(false);
    }
  }

  /**
   * 拖拽改尺寸。
   *
   * 用 window 上的 pointermove/pointerup，而不是把手元素自己的事件：这样即使
   * 指针移出把手、离开卡片、甚至离开视口，拖动依然跟随，松手也一定能落库。
   */
  useEffect(() => {
    if (!resizingId) return;

    function onMove(event: PointerEvent) {
      const d = dragRef.current;
      if (!d) return;
      const dx = event.clientX - d.startX;
      const dy = event.clientY - d.startY;
      let w = d.startW;
      let h = d.startH;
      if (d.handle.includes('e')) w = Math.round((d.startW * UNIT_W + dx) / UNIT_W);
      if (d.handle.includes('w')) w = Math.round((d.startW * UNIT_W - dx) / UNIT_W);
      if (d.handle.includes('s')) h = Math.round((d.startH * UNIT_H + dy) / UNIT_H);
      if (d.handle.includes('n')) h = Math.round((d.startH * UNIT_H - dy) / UNIT_H);
      w = Math.min(6, Math.max(1, w));
      h = Math.min(6, Math.max(1, h));
      if (w === d.w && h === d.h) return;
      d.w = w;
      d.h = h;
      setCards((prev) => prev.map((card) => (card.id === d.cardId ? { ...card, w, h } : card)));
    }

    function onUp() {
      const d = dragRef.current;
      setResizingId(null);
      dragRef.current = null;
      if (!d || (d.w === d.startW && d.h === d.startH)) return;
      void apiFetch(`/api/admin/cards/${d.cardId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ w: d.w, h: d.h }),
      })
        .then(() => { showToast('卡片尺寸保存成功'); router.refresh(); })
        .catch((caught: unknown) => {
          setMessage(caught instanceof Error ? caught.message : '尺寸保存失败');
        });
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [resizingId, router]);

  function startResize(event: ReactPointerEvent<HTMLSpanElement>, card: AdminCard, handle: string) {
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;
    dragRef.current = {
      cardId: card.id,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      startW: card.w,
      startH: card.h,
      w: card.w,
      h: card.h,
    };
    setSelectedId(card.id);
    setResizingId(card.id);
  }

  /** 编辑框里的数字宽高：不想拖拽时直接填。 */
  async function saveSize(card: AdminCard, w: number, h: number) {
    if (busy) return;
    const nextW = Math.min(6, Math.max(1, Math.round(w) || 1));
    const nextH = Math.min(6, Math.max(1, Math.round(h) || 1));
    if (nextW === card.w && nextH === card.h) return;
    setBusy(true);
    setCards((prev) => prev.map((entry) => (entry.id === card.id ? { ...entry, w: nextW, h: nextH } : entry)));
    try {
      await apiFetch(`/api/admin/cards/${card.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ w: nextW, h: nextH }),
      });
      showToast('卡片尺寸保存成功');
      router.refresh();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : '尺寸保存失败');
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  /** 折叠/展开某张容器卡片的子层；同层手风琴：展开一个时其他同级容器自动收起。 */
  function toggleCollapse(cardId: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (!next.has(cardId)) {
        next.add(cardId);
        return next;
      }
      // 展开时：同一层的其他容器卡片全部收起（同层最多一个展开）
      const target = cards.find((card) => card.id === cardId);
      if (target) {
        for (const sibling of cards.filter(
          (card) =>
            card.kind === 'container' && card.parentId === target.parentId && card.id !== cardId,
        )) {
          next.add(sibling.id);
        }
      }
      next.delete(cardId);
      return next;
    });
  }

  function setAllCollapsed(collapsed: boolean) {
    const parentsWithChildren = new Set<string>(
      cards.filter((card) => card.parentId !== null).map((card) => card.parentId as string),
    );
    setCollapsedIds(collapsed ? parentsWithChildren : new Set());
  }

  /** 在指定卡片前插入一张新卡（同层后面的卡片自动后移一层）。 */
  async function insertBefore(card: AdminCard) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const created = await apiFetch<{ card: AdminCard }>('/api/admin/cards', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: '新卡片',
          subtitle: '',
          kind: 'container',
          visibility: 'public',
          insertBeforeId: card.id,
        }),
      });
      await refresh();
      if (modern) {
        setSelectedId(created.card.id);
        setEditCollapsed(false);
      }
      router.refresh();
      setMessage(`已在「${card.title}」前面插入一张卡片，同层后面的卡片已自动后移`);
      showToast('卡片保存成功');
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : '插入失败');
    } finally {
      setBusy(false);
    }
  }

  /** 站长审核卡片：通过即公开可见。 */
  async function review(card: AdminCard, decision: 'approve' | 'reject') {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch(`/api/admin/cards/${card.id}/review`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      setMessage(decision === 'approve' ? `「${card.title}」已通过审核，现在对外可见` : `「${card.title}」已拒绝`);
      await refresh();
      router.refresh();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : '审核失败');
    } finally {
      setBusy(false);
    }
  }

  /** 同层内上移/下移卡片。 */
  async function move(card: AdminCard, direction: 'up' | 'down') {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch(`/api/admin/cards/${card.id}/move`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ direction }),
      });
      setMessage(direction === 'up' ? `「${card.title}」已上移` : `「${card.title}」已下移`);
      showToast('卡片排序保存成功');
      await refresh();
      router.refresh();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : '移动失败');
    } finally {
      setBusy(false);
    }
  }

  /**
   * 树形渲染：每一层单独一个网格，子层带缩进和「属于哪张卡片」的标题。
   * 容器卡片可以折叠/展开它的子层（伸缩式）。
   */
  function renderLevel(parentId: string | null, depth: number): React.ReactNode {
    const items = cards.filter((card) => card.parentId === parentId);
    const subContainers = items.filter((card) => card.kind === 'container');

    return (
      <div key={parentId ?? 'root'} style={{ display: 'grid', gap: '0.6rem' }}>
        {depth > 0 && (
          <p className="card-editor-level-title" style={{ marginLeft: (depth - 1) * 18 }}>
            「{parentTitle(parentId)}」内的子卡片 · 第 {depth} 层（{items.length}）
          </p>
        )}

        {items.length > 0 ? (
          <div className="card-editor-grid" style={{ marginLeft: (depth - 1) * 18 > 0 ? (depth - 1) * 18 : undefined }}>
            {items.map((card) => {
              const childCount = cards.filter((entry) => entry.parentId === card.id).length;
              const statusMeta = STATUS_META[card.status] ?? { label: card.status, className: 'badge-neutral' };
              const isCollapsed = collapsedIds.has(card.id);
              return (
                <div
                  key={card.id}
                  className={`card-editor-tile${selectedId === card.id ? ' selected' : ''}${resizingId === card.id ? ' resizing' : ''}${isCollapsed ? ' collapsed' : ''}`}
                  style={{ gridColumn: `span ${card.w}`, gridRow: `span ${isCollapsed ? 1 : card.h}` }}
                  onClick={() => { setSelectedId(card.id); setEditCollapsed(false); setEditorCollapsed(false); }}
                >
                  {/* 伸缩式：每张卡片都能单独收缩成一格标题条 */}
                  <button
                    type="button"
                    className="ct-collapse"
                    title={isCollapsed ? '展开卡片' : '收缩卡片'}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleCollapse(card.id);
                    }}
                  >
                    {isCollapsed ? '▸' : '▾'}
                  </button>

                  {isCollapsed ? (
                    <div className="ct-title ct-title-collapsed">
                      {card.title}
                      {card.kind === 'container' && childCount > 0 && (
                        <span className="ct-meta" style={{ marginLeft: '0.4rem' }}>
                          {childCount} 个子卡片
                        </span>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="ct-title">{card.title}</div>
                      <div className="ct-meta">
                        {card.kind} · {VISIBILITY_LABELS[card.visibility] ?? card.visibility} · {card.w}×{card.h}
                        <span className={`badge ${statusMeta.className}`} style={{ marginLeft: '0.35rem' }}>
                          {statusMeta.label}
                        </span>
                      </div>
                      {!modern && card.kind !== 'container' && <div className="ct-meta">（不能再往里放卡片）</div>}
                      <button
                        type="button"
                        className="ct-add-child"
                        disabled={modern && (busy || card.kind !== 'container')}
                        title="在这张卡片里新增子卡片"
                        onClick={(event) => {
                          event.stopPropagation();
                          if (modern) beginNew(card.id);
                          else {
                            setNewParentId(card.id);
                            setSelectedId(card.id);
                            titleRef.current?.focus();
                          }
                        }}
                      >
                        + 子卡片
                      </button>
                      {HANDLES.map((h) => (
                        <span
                          key={h}
                          className={`resize-handle handle-${h}`}
                          title="拖动调整大小"
                          onPointerDown={(e) => startResize(e, card, h)}
                        />
                      ))}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          depth === 0 && <p style={{ color: 'var(--muted)' }}>还没有卡片，先新增一张。</p>
        )}

        {/* 子层：容器卡片只要被折叠，整棵子树都不渲染 */}
        {subContainers.map((child) => (collapsedIds.has(child.id) ? null : renderLevel(child.id, depth + 1)))}
      </div>
    );
  }

  function beginNew(parentId = '') {
    setSelectedId(null);
    setNewParentId(parentId);
    setDraftKey((value) => value + 1);
    setMessage(null);
    setEditCollapsed(false);
    setEditorCollapsed(false);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      formRef.current?.querySelector<HTMLInputElement>('input[name="title"]')?.focus({ preventScroll: true });
    });
  }

  function cardPath(card: AdminCard): string {
    const parts = [card.title];
    const seen = new Set([card.id]);
    let parent = cards.find((entry) => entry.id === card.parentId);
    while (parent && !seen.has(parent.id)) {
      parts.unshift(parent.title);
      seen.add(parent.id);
      parent = cards.find((entry) => entry.id === parent?.parentId);
    }
    return parts.join(' / ');
  }

  function renderTree(parentId: string | null, ancestors = new Set<string>()): React.ReactNode {
    return cards.filter((card) => card.parentId === parentId && !ancestors.has(card.id)).map((card) => {
      const children = cards.filter((entry) => entry.parentId === card.id);
      const collapsed = collapsedIds.has(card.id);
      const status = STATUS_META[card.status];
      return <li key={card.id}>
        <div className={`cards-workspace-row${selectedId === card.id ? ' is-selected' : ''}`}>
          <button type="button" className="cards-tree-toggle" aria-label={`${collapsed ? '展开' : '折叠'}「${card.title}」`} aria-expanded={!collapsed} onClick={() => toggleCollapse(card.id)}>
            {collapsed ? '▸' : '▾'}
          </button>
          <button type="button" className="cards-tree-select" aria-pressed={selectedId === card.id} onClick={() => { setSelectedId(card.id); setEditCollapsed(false); setEditorCollapsed(false); setMessage(null); }}>
            <strong>{card.title}</strong>
            <small>{KIND_LABELS[card.kind] ?? card.kind} · {VISIBILITY_LABELS[card.visibility]} · {card.w}×{card.h}{children.length > 0 ? ` · ${children.length} 个子卡片` : ''}</small>
            {!collapsed && <span className={`badge ${status?.className ?? 'badge-neutral'}`}>{status?.label ?? card.status}</span>}
          </button>
        </div>
        {!collapsed && children.length > 0 && <ul>{renderTree(card.id, new Set([...ancestors, card.id]))}</ul>}
      </li>;
    });
  }

  if (modern) {
    const siblings = cards.filter((card) => card.parentId === selected?.parentId);
    const selectedIndex = siblings.findIndex((card) => card.id === selectedId);
    const parentOptions = parentCandidates(selected?.id).map((card) => ({ id: card.id, label: cardPath(card) }));
    return <div className="cards-workspace">
      {loadError && <div role="alert" className="cards-workspace-notice">{loadError} <button type="button" onClick={() => void refresh()}>重新加载</button></div>}
      {message && <p role="status" className="cards-workspace-notice">{message}</p>}
      <div className="cards-workspace-columns">
        <section className="cards-workspace-panel cards-library" aria-label="卡片层级">
          <div className="cards-workspace-heading"><h2>卡片层级 <small>{cards.length}</small></h2><button type="button" className="primary" disabled={busy} onClick={() => beginNew()}>＋ 新建</button></div>
          <div className="cards-workspace-actions"><button type="button" onClick={() => setAllCollapsed(false)}>全部展开</button><button type="button" onClick={() => setAllCollapsed(true)}>全部折叠</button></div>
          {loading ? <p className="muted" role="status">正在加载卡片…</p> : cards.length === 0 ? <p className="muted">还没有卡片，填写右侧表单开始创建。</p> : <ul className="cards-tree">{renderTree(null)}</ul>}
        </section>
        <section className="cards-workspace-panel cards-inspector" aria-label="卡片设置" aria-busy={busy}>
          <div className="cards-workspace-heading"><div><h2>{selected ? '编辑卡片' : '新建卡片'}</h2><p className="muted">{selected ? cardPath(selected) : newParentId ? `添加到「${parentTitle(newParentId)}」` : '添加到下载区首页'}</p></div><button type="button" aria-expanded={!editorCollapsed} onClick={() => setEditorCollapsed((value) => !value)}>{editorCollapsed ? '展开编辑器' : '收起编辑器'}</button></div>
          <div hidden={editorCollapsed}>
            {selected && <>
              <div className="cards-workspace-actions cards-context-actions">
                <button type="button" disabled={busy || selected.kind !== 'container'} onClick={() => beginNew(selected.id)}>＋ 子卡片</button>
                <button type="button" disabled={busy} onClick={() => beginNew(selected.parentId ?? '')}>＋ 同级卡片</button>
                <button type="button" disabled={busy} onClick={() => void insertBefore(selected)}>插到前面</button>
                <button type="button" disabled={busy || selectedIndex <= 0} onClick={() => void move(selected, 'up')}>↑ 上移</button>
                <button type="button" disabled={busy || selectedIndex === siblings.length - 1} onClick={() => void move(selected, 'down')}>↓ 下移</button>
              </div>
              <div className="cards-workspace-heading cards-section-heading"><h3>内容与访问设置</h3><button type="button" aria-expanded={!editCollapsed} onClick={() => setEditCollapsed((value) => !value)}>{editCollapsed ? '展开表单' : '收起表单'}</button></div>
            </>}
            <div hidden={editCollapsed && !!selected}>
              <CardSettingsForm key={selected?.id ?? `new-${draftKey}`} card={selected} formRef={formRef} parents={parentOptions} newParentId={newParentId} onParentChange={setNewParentId} busy={busy} onSubmit={selected ? saveSelected : submit} />
            </div>
            {selected && <>
              <div className="cards-section-heading"><h3>尺寸</h3><p className="muted">修改后自动保存，也可在下方预览中拖动卡片边缘。</p></div>
              <div className="cards-size-inputs">
                <label>宽度<input aria-label="卡片宽度" type="number" min={1} max={6} value={selected.w} disabled={busy || !!resizingId} onChange={(event) => void saveSize(selected, Number(event.target.value), selected.h)} /></label>
                <label>高度<input aria-label="卡片高度" type="number" min={1} max={6} value={selected.h} disabled={busy || !!resizingId} onChange={(event) => void saveSize(selected, selected.w, Number(event.target.value))} /></label>
                <span className="muted">1–6 个网格单位</span>
              </div>
              <div className="cards-review-row">
                <span className={`badge ${STATUS_META[selected.status]?.className ?? 'badge-neutral'}`}>{STATUS_META[selected.status]?.label ?? selected.status}</span>
                {isOwner && selected.status === 'pending' && <><button type="button" className="primary" disabled={busy} onClick={() => void review(selected, 'approve')}>通过审核</button><button type="button" disabled={busy} onClick={() => void review(selected, 'reject')}>拒绝</button></>}
                {!isOwner && selected.status === 'pending' && <small className="muted">等待站长审核后对外显示</small>}
                <button type="button" className="cards-delete" disabled={busy} onClick={() => void remove(selected)}>删除卡片</button>
              </div>
            </>}
            <p className="muted cards-editor-hint">{isOwner ? '站长创建的卡片直接发布；可在此审核管理员提交的卡片。' : '管理员创建的卡片需站长审核后发布。'}</p>
          </div>
        </section>
      </div>
      <section className="cards-workspace-panel cards-layout-preview" aria-label="卡片布局预览">
        <div className="cards-workspace-heading"><div><h2>布局预览</h2><p className="muted">点击卡片编辑，拖动边缘圆点调整尺寸；展开容器可查看子层。</p></div></div>
        <div className="cards-preview-scroll">{renderLevel(null, 0)}</div>
      </section>
    </div>;
  }

  return (
    <div>
      {/* 编辑器固定在页面顶部，可收起/展开 */}
      <div className="card-editor-pin">
        <div className="card-editor-pin-bar">
          <strong>卡片编辑器</strong>
          <button type="button" onClick={() => setEditorCollapsed((value) => !value)}>
            {editorCollapsed ? '▸ 展开编辑器' : '▾ 收起编辑器'}
          </button>
        </div>
        {!editorCollapsed && (
          <div className="card-editor-pin-body">
          <p style={{ margin: '0 0 0.6rem', color: 'var(--muted)', fontSize: '0.85rem' }}>
            卡片无限套娃（子卡片可折叠，同层最多展开一个）；管理员新建的卡片要<strong>站长审核</strong>后才对外可见。
            点击卡片可编辑并移动层级，拖动圆点改尺寸。
          </p>

      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
        <button type="button" onClick={() => setAllCollapsed(true)}>全部折叠</button>
        <button type="button" onClick={() => setAllCollapsed(false)}>全部展开</button>
        <span className="muted" style={{ fontSize: '0.8rem' }}>
          {isOwner ? '你是站长：待审核卡片可直接通过/拒绝' : '你是管理员：新卡片待站长审核'}
        </span>
      </div>

      <form key={`new-${draftKey}`} onSubmit={submit} style={{ display: 'grid', gap: '0.45rem', marginBottom: '1rem', maxWidth: 620 }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input
            ref={titleRef}
            name="title"
            placeholder="卡片标题"
            required
            style={{ flex: '1 1 160px', padding: '0.4rem' }}
          />
          <input
            name="subtitle"
            placeholder="简介（支持 Markdown，[链接文字](https://…) 直接内嵌链接）"
            style={{ flex: '1 1 320px', padding: '0.4rem' }}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <select name="visibility" style={{ padding: '0.4rem' }}>
            {VISIBILITY_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {VISIBILITY_LABELS[value]}
              </option>
            ))}
          </select>
          <select
            name="parentId"
            value={newParentId}
            onChange={(event) => setNewParentId(event.target.value)}
            style={{ padding: '0.4rem' }}
            aria-label="放进哪张卡片"
          >
            <option value="">根层（下载区首页）</option>
            {parentCandidates().map((card) => (
              <option key={card.id} value={card.id}>
                在「{card.title}」内
              </option>
            ))}
          </select>
        </div>
        <CardLinkFields card={null} />
        <button type="submit" className="primary" style={{ alignSelf: 'flex-start' }}>
          {newParentId ? `新增子卡片到「${parentTitle(newParentId)}」` : '新增卡片'}
        </button>
      </form>

      {selected && (
        <form
          key={selected.id}
          onSubmit={saveSelected}
          style={{ display: 'grid', gap: '0.45rem', marginBottom: '1rem', padding: '0.75rem', border: '1px solid var(--accent-strong)', borderRadius: 12 }}
        >
          {/* 编辑框自己也可收缩 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <strong>编辑：{selected.title}</strong>
            <button
              type="button"
              onClick={() => setEditCollapsed(!editCollapsed)}
              title={editCollapsed ? '展开编辑框' : '收缩编辑框'}
            >
              {editCollapsed ? '▸ 展开编辑' : '▾ 收缩编辑'}
            </button>
            <button
              type="button"
              title="在选中卡片里插入一张卡片"
              onClick={() => {
                setNewParentId(selected.id);
                setEditCollapsed(false);
                titleRef.current?.focus();
              }}
            >
              ⇢ 插入子卡片
            </button>
            {selected.parentId && (
              <button
                type="button"
                title="插入一张与它同级的卡片（放在父卡片里）"
                onClick={() => {
                  setNewParentId(selected.parentId ?? '');
                  setEditCollapsed(false);
                  titleRef.current?.focus();
                }}
              >
                ⇥ 插入同级卡片
              </button>
            )}
            <button
              type="button"
              title="在选中卡片前面插入一张卡片，后面的卡片自动后移一层"
              onClick={() => void insertBefore(selected)}
            >
              ⇢ 插到前面
            </button>
            <span title="同层内调整顺序" style={{ display: 'inline-flex', gap: '0.3rem' }}>
              <button type="button" title="上移一层" onClick={() => void move(selected, 'up')}>↑ 上移</button>
              <button type="button" title="下移一层" onClick={() => void move(selected, 'down')}>↓ 下移</button>
            </span>
          </div>

          {!editCollapsed && (
            <>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <input name="title" defaultValue={selected.title} placeholder="标题" required style={{ flex: '1 1 160px', padding: '0.4rem' }} />
            <input
              name="subtitle"
              defaultValue={selected.subtitle}
              placeholder="简介（支持 Markdown，[链接文字](https://…) 直接内嵌链接）"
              style={{ flex: '1 1 320px', padding: '0.4rem' }}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <select name="visibility" defaultValue={selected.visibility} style={{ padding: '0.4rem' }}>
              {VISIBILITY_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {VISIBILITY_LABELS[value]}
                </option>
              ))}
            </select>
            <select
              name="parentId"
              defaultValue={selected.parentId ?? ''}
              style={{ padding: '0.4rem' }}
              aria-label="所属卡片"
            >
              <option value="">根层（下载区首页）</option>
              {parentCandidates(selected.id).map((card) => (
                <option key={card.id} value={card.id}>
                  移动到「{card.title}」内
                </option>
              ))}
            </select>
          </div>
          <CardLinkFields card={selected} />
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              宽
              <input
                type="number"
                min={1}
                max={6}
                value={selected.w}
                onChange={(event) => void saveSize(selected, Number(event.target.value), selected.h)}
                style={{ width: 64, padding: '0.3rem 0.4rem' }}
              />
            </label>
            <label style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              高
              <input
                type="number"
                min={1}
                max={6}
                value={selected.h}
                onChange={(event) => void saveSize(selected, selected.w, Number(event.target.value))}
                style={{ width: 64, padding: '0.3rem 0.4rem' }}
              />
            </label>
            <span className="muted" style={{ fontSize: '0.8rem' }}>
              （1–6 个网格单位，也可直接拖动卡片四周的圆点）
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
            <button type="submit" className="primary">
              保存
            </button>
            <button type="button" onClick={() => void remove(selected)} style={{ color: '#dc2626' }}>
              删除
            </button>
            {isOwner && selected.status === 'pending' && (
              <>
                <button type="button" className="primary" onClick={() => void review(selected, 'approve')}>
                  通过审核
                </button>
                <button type="button" style={{ color: '#dc2626' }} onClick={() => void review(selected, 'reject')}>
                  拒绝
                </button>
              </>
            )}
            {!isOwner && selected.status === 'pending' && (
              <span className="muted" style={{ alignSelf: 'center', fontSize: '0.8rem' }}>
                待站长审核
              </span>
            )}
          </div>
            </>
          )}
        </form>
      )}

      {message && <p style={{ color: message.includes('失败') ? '#dc2626' : 'var(--accent-strong)' }}>{message}</p>}
          </div>
        )}
      </div>

      {renderLevel(null, 0)}
    </div>
  );
}
