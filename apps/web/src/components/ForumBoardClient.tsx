'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Breadcrumbs,
  Button,
  Chip,
  Drawer,
  Input,
  Label,
  Modal,
  Pagination,
  Switch,
  TextField,
  buttonVariants,
  toast,
} from '@heroui/react';
import {
  Clock,
  Eye,
  Heart,
  Lock,
  MessageSquare,
  PanelLeftOpen,
  PenSquare,
  Pin,
} from 'lucide-react';
import { apiFetch, getErrorMessage } from '../lib/api-client';
import { DEFAULT_PAGE_SIZE, VISIBILITY_LABELS } from '../lib/constants';
import { clampExcerpt, formatRelativeTime, isStaff } from '../lib/format';
import { stripMarkdown } from '../lib/markdown';
import type { BoardItem, TopicItem } from '../lib/types';
import { useApp } from './AppProviders';
import { MarkdownEditor } from './MarkdownEditor';

interface ForumBoardClientProps {
  board: BoardItem;
  initialTopics: TopicItem[];
  initialTotal: number;
  initialOffset: number;
}

function defaultScheduledValue(): string {
  const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
  d.setSeconds(0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ForumBoardClient({
  board,
  initialTopics,
  initialTotal,
  initialOffset,
}: ForumBoardClientProps) {
  const router = useRouter();
  const { auth, boards } = useApp();

  const [boardsDrawerOpen, setBoardsDrawerOpen] = useState(false);

  const [topics, setTopics] = useState<TopicItem[]>(initialTopics);
  const [total, setTotal] = useState(initialTotal);
  const [offset, setOffset] = useState(initialOffset);
  const [loadingPage, setLoadingPage] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [useSchedule, setUseSchedule] = useState(false);
  const [scheduledLocal, setScheduledLocal] = useState(defaultScheduledValue);
  const [submitting, setSubmitting] = useState(false);

  const staff = isStaff(auth?.user.role);
  const canPost =
    (board.posting_policy !== 'staff' || staff) &&
    (auth || board.policy?.visibility === 'public');

  const page = Math.floor(offset / DEFAULT_PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / DEFAULT_PAGE_SIZE));

  const fetchPage = async (nextOffset: number) => {
    setLoadingPage(true);
    try {
      const res = await apiFetch<{ topics: TopicItem[]; total: number }>(
        `/api/forum/boards/${encodeURIComponent(board.slug)}/topics?offset=${nextOffset}&limit=${DEFAULT_PAGE_SIZE}`,
      );
      setTopics(res.topics ?? []);
      setTotal(res.total ?? 0);
      setOffset(nextOffset);
      router.replace(`/forum/${encodeURIComponent(board.slug)}?offset=${nextOffset}`, {
        scroll: true,
      });
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setLoadingPage(false);
    }
  };

  const handleCreateTopic = async () => {
    if (title.trim().length < 2) {
      toast.warning('标题长度需至少 2 个字符');
      return;
    }
    if (!content.trim()) {
      toast.warning('请填写主题正文');
      return;
    }

    let scheduledAt: string | undefined;
    if (useSchedule) {
      const parsed = new Date(scheduledLocal);
      if (Number.isNaN(parsed.getTime())) {
        toast.warning('请选择有效的定时发布时间');
        return;
      }
      parsed.setSeconds(0, 0);
      scheduledAt = parsed.toISOString();
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        topic: TopicItem;
        needsReview: boolean;
      }>(`/api/forum/boards/${encodeURIComponent(board.slug)}/topics`, {
        method: 'POST',
        body: {
          title: title.trim(),
          content: content.trim(),
          ...(scheduledAt ? { scheduledAt } : {}),
        },
      });
      setCreateOpen(false);
      setTitle('');
      setContent('');
      setUseSchedule(false);

      if (res.needsReview) {
        toast.info('主题已提交，进入审核队列，通过后将自动展示');
        return;
      }
      if (scheduledAt) {
        toast.success('定时发布已创建，到达指定时间后将自动公开');
        return;
      }
      toast.success('主题发布成功');
      router.push(`/forum/${encodeURIComponent(board.slug)}/${res.topic.id}`);
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onPress={() => setBoardsDrawerOpen(true)}
          >
            <PanelLeftOpen className="size-4" />
            <span>切换版块</span>
          </Button>
          <Breadcrumbs>
            <Breadcrumbs.Item onPress={() => router.push('/forum')}>论坛</Breadcrumbs.Item>
            <Breadcrumbs.Item>{board.name}</Breadcrumbs.Item>
          </Breadcrumbs>
        </div>
      </div>

      <Drawer.Backdrop variant="opaque" isOpen={boardsDrawerOpen} onOpenChange={setBoardsDrawerOpen}>
        <Drawer.Content placement="left">
          <Drawer.Dialog className="w-64 max-w-[82vw] bg-overlay">
            <Drawer.CloseTrigger />
            <Drawer.Header>
              <Drawer.Heading className="text-base">论坛版块</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="flex flex-col gap-0.5">
              <Link
                href="/forum"
                onClick={() => setBoardsDrawerOpen(false)}
                className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-muted transition-colors hover:bg-surface-secondary/60 hover:text-foreground"
              >
                <span>全部版块</span>
                <span className="text-xs tabular-nums">
                  {boards.reduce((acc, b) => acc + (b.topic_count ?? 0), 0)}
                </span>
              </Link>
              {boards.map((item) => {
                const active = item.slug === board.slug;
                return (
                  <Link
                    key={item.id}
                    href={`/forum/${encodeURIComponent(item.slug)}`}
                    onClick={() => setBoardsDrawerOpen(false)}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                      active
                        ? 'bg-surface-secondary font-medium text-foreground'
                        : 'text-muted hover:bg-surface-secondary/60 hover:text-foreground'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {item.posting_policy === 'staff' ? (
                        <Lock className="size-3.5 shrink-0" />
                      ) : (
                        <MessageSquare className="size-3.5 shrink-0" />
                      )}
                      <span className="truncate whitespace-nowrap">{item.name}</span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums">{item.topic_count ?? 0}</span>
                  </Link>
                );
              })}
            </Drawer.Body>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>

      <header className="flex flex-col gap-4 border-b border-separator pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{board.name}</h1>
            <Chip size="sm" variant="soft">
              {VISIBILITY_LABELS[board.policy?.visibility ?? 'public'] ?? '公开'}
            </Chip>
            {board.posting_policy === 'staff' ? (
              <Chip size="sm" variant="soft" color="warning">
                <Lock className="size-3" />
                仅管理员可发帖
              </Chip>
            ) : null}
          </div>
          {board.description ? (
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{board.description}</p>
          ) : null}
          <p className="mt-2 text-xs text-muted tabular-nums">
            共 {total} 个主题 · {board.post_count ?? 0} 篇帖子
          </p>
        </div>

        <div className="shrink-0">
          {canPost ? (
            <Button variant="primary" onPress={() => setCreateOpen(true)}>
              <PenSquare className="size-4" />
              发布新主题
            </Button>
          ) : !auth ? (
            <Link href="/login" className={buttonVariants({ variant: 'secondary' })}>
              登录后发帖
            </Link>
          ) : null}
        </div>
      </header>

      {topics.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted">
          该版块暂时还没有主题。
        </div>
      ) : (
        <div
          className={`divide-y divide-separator border-b border-separator transition-opacity ${
            loadingPage ? 'opacity-60' : ''
          }`}
        >
          {topics.map((topic) => {
            const firstExcerpt = topic.preview?.firstPost?.contentExcerpt
              ? clampExcerpt(stripMarkdown(topic.preview.firstPost.contentExcerpt), 140)
              : '';
            const author = topic.authorDisplayName || topic.authorUsername || '匿名成员';
            return (
              <article key={topic.id} className="py-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  {topic.is_pinned ? (
                    <Chip size="sm" variant="soft" color="warning">
                      <Pin className="size-3" />
                      置顶
                    </Chip>
                  ) : null}
                  {topic.is_locked ? (
                    <Chip size="sm" variant="tertiary">
                      <Lock className="size-3" />
                      锁定
                    </Chip>
                  ) : null}
                  <span className="font-medium text-foreground">{author}</span>
                  <span>·</span>
                  <time dateTime={topic.created_at}>{formatRelativeTime(topic.created_at)}</time>
                </div>

                <Link
                  href={`/forum/${encodeURIComponent(board.slug)}/${topic.id}`}
                  className="mt-1.5 block text-base font-semibold tracking-tight text-foreground transition-colors hover:text-accent"
                >
                  {topic.title}
                </Link>

                {firstExcerpt ? (
                  <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">
                    {firstExcerpt}
                  </p>
                ) : null}

                {topic.preview?.topReplies && topic.preview.topReplies.length > 0 ? (
                  <div className="mt-3 flex flex-col gap-1.5 border-l-2 border-separator pl-3">
                    {topic.preview.topReplies.slice(0, 2).map((reply, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-3 text-xs">
                        <p className="line-clamp-1 text-muted">
                          <span className="font-medium text-foreground">
                            {reply.authorDisplayName || reply.authorUsername || '成员'}：
                          </span>
                          {clampExcerpt(stripMarkdown(reply.contentExcerpt), 80)}
                        </p>
                        {reply.likeCount > 0 ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-muted tabular-nums">
                            <Heart className="size-3" />
                            {reply.likeCount}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className="mt-3 flex items-center gap-4 text-xs text-muted tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="size-3.5" />
                    {topic.reply_count} 回复
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Eye className="size-3.5" />
                    {topic.view_count} 浏览
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {totalPages > 1 ? (
        <div className="flex justify-center pt-2">
          <Pagination size="sm">
            <Pagination.Summary>
              第 {page} / {totalPages} 页 · 共 {total} 条
            </Pagination.Summary>
            <Pagination.Content>
              <Pagination.Item>
                <Pagination.Previous
                  isDisabled={page <= 1 || loadingPage}
                  onPress={() => void fetchPage(Math.max(0, (page - 2) * DEFAULT_PAGE_SIZE))}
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
                  isDisabled={page >= totalPages || loadingPage}
                  onPress={() => void fetchPage(page * DEFAULT_PAGE_SIZE)}
                >
                  <span>下一页</span>
                  <Pagination.NextIcon />
                </Pagination.Next>
              </Pagination.Item>
            </Pagination.Content>
          </Pagination>
        </div>
      ) : null}

      {/* 发布新主题 Modal */}
      <Modal.Backdrop isOpen={createOpen} onOpenChange={setCreateOpen}>
        <Modal.Container size="lg">
          <Modal.Dialog className="sm:max-w-2xl">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>在「{board.name}」发布新主题</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-4">
              <TextField fullWidth>
                <Label>标题</Label>
                <Input
                  variant="secondary"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  placeholder="清晰概括讨论主题（2–120 字）"
                />
              </TextField>

              <MarkdownEditor
                value={content}
                onChange={setContent}
                rows={8}
                ariaLabel="主题正文"
                allowMediaUpload={Boolean(auth)}
              />

              <div className="flex flex-col gap-2 border-t border-separator pt-3">
                <Switch isSelected={useSchedule} onChange={setUseSchedule}>
                  <Switch.Content>
                    <Switch.Control>
                      <Switch.Thumb />
                    </Switch.Control>
                    <Label className="inline-flex items-center gap-1.5 text-sm">
                      <Clock className="size-3.5 text-muted" />
                      定时发布（1 小时至 3 个月内，精确到分钟）
                    </Label>
                  </Switch.Content>
                </Switch>
                {useSchedule ? (
                  <TextField className="w-64" aria-label="定时发布时间">
                    <Input
                      type="datetime-local"
                      variant="secondary"
                      step={60}
                      value={scheduledLocal}
                      onChange={(e) => setScheduledLocal(e.target.value)}
                    />
                  </TextField>
                ) : null}
              </div>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onPress={() => setCreateOpen(false)}>
                取消
              </Button>
              <Button
                variant="primary"
                isDisabled={submitting}
                onPress={() => void handleCreateTopic()}
              >
                {submitting ? '发布中…' : useSchedule ? '创建定时主题' : '发布主题'}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </div>
  );
}
