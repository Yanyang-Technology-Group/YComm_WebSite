'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Breadcrumbs,
  Button,
  Chip,
  Dropdown,
  Label,
  ListBox,
  Modal,
  Pagination,
  Select,
  Separator,
  toast,
} from '@heroui/react';
import {
  CornerUpLeft,
  Eye,
  Heart,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Pin,
  Share2,
  Trash2,
  Unlock,
} from 'lucide-react';
import { apiFetch, getErrorMessage } from '../lib/api-client';
import { TOPIC_POST_PAGE_SIZE } from '../lib/constants';
import { clampExcerpt, formatDateTime, formatRelativeTime, isStaff } from '../lib/format';
import { stripMarkdown } from '../lib/markdown';
import type { BoardItem, PostItem, TopicItem } from '../lib/types';
import { useApp } from './AppProviders';
import { MarkdownContent } from './MarkdownContent';
import { MarkdownEditor } from './MarkdownEditor';
import { UserAvatar, UserBadgeChips } from './UserIdentity';

interface TopicDetailClientProps {
  board: BoardItem;
  initialTopic: TopicItem;
  initialPosts: PostItem[];
  initialLikedPostIds: string[];
  initialShares: number;
  initialOffset: number;
}

export function TopicDetailClient({
  board,
  initialTopic,
  initialPosts,
  initialLikedPostIds,
  initialShares,
  initialOffset,
}: TopicDetailClientProps) {
  const router = useRouter();
  const { auth, boards } = useApp();

  const [topic, setTopic] = useState<TopicItem>(initialTopic);
  const [posts, setPosts] = useState<PostItem[]>(initialPosts);
  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set(initialLikedPostIds));
  const [shareCount, setShareCount] = useState(initialShares);
  const [offset, setOffset] = useState(initialOffset);
  const [loadingPage, setLoadingPage] = useState(false);

  const [replyContent, setReplyContent] = useState('');
  const [replyToPost, setReplyToPost] = useState<PostItem | null>(null);
  const [submittingReply, setSubmittingReply] = useState(false);

  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [moveOpen, setMoveOpen] = useState(false);
  const [targetBoardId, setTargetBoardId] = useState(board.id);
  const [moving, setMoving] = useState(false);

  const staff = isStaff(auth?.user.role);
  const isTopicAuthor = Boolean(auth && topic.author_id && topic.author_id === auth.user.id);
  const canReply =
    !topic.is_locked &&
    (board.posting_policy !== 'staff' || staff) &&
    (Boolean(auth) || board.policy?.visibility === 'public');

  const totalPosts = Math.max(posts.length, (topic.reply_count ?? 0) + 1);
  const page = Math.floor(offset / TOPIC_POST_PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(totalPosts / TOPIC_POST_PAGE_SIZE));

  const postById = useMemo(() => new Map(posts.map((p) => [p.id, p])), [posts]);

  const reloadTopic = async (nextOffset = offset) => {
    setLoadingPage(true);
    try {
      const res = await apiFetch<{
        topic: TopicItem;
        posts: PostItem[];
        likedPostIds: string[];
        counts: { shares: number };
      }>(`/api/forum/topics/${topic.id}?offset=${nextOffset}`);
      setTopic(res.topic);
      setPosts(res.posts ?? []);
      setLikedIds(new Set(res.likedPostIds ?? []));
      setShareCount(res.counts?.shares ?? 0);
      setOffset(nextOffset);
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setLoadingPage(false);
    }
  };

  const handleToggleLike = async (post: PostItem) => {
    if (!auth) {
      toast.info('登录后即可点赞');
      return;
    }
    const already = likedIds.has(post.id);
    try {
      await apiFetch(`/api/forum/posts/${post.id}/${already ? 'unlike' : 'like'}`, {
        method: 'POST',
      });
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (already) next.delete(post.id);
        else next.add(post.id);
        return next;
      });
      setPosts((prev) =>
        prev.map((item) =>
          item.id === post.id
            ? { ...item, likeCount: Math.max(0, (item.likeCount ?? 0) + (already ? -1 : 1)) }
            : item,
        ),
      );
    } catch (error) {
      toast.danger(getErrorMessage(error));
    }
  };

  const handleShare = async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (shareUrl && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      if (auth) {
        const res = await apiFetch<{ shareCount: number }>(`/api/forum/topics/${topic.id}/share`, {
          method: 'POST',
        });
        setShareCount(res.shareCount ?? shareCount + 1);
      }
      toast.success('已复制主题链接');
    } catch (error) {
      toast.danger(getErrorMessage(error, '复制链接失败'));
    }
  };

  const handleSubmitReply = async () => {
    if (!replyContent.trim()) {
      toast.warning('请填写回复内容');
      return;
    }
    setSubmittingReply(true);
    try {
      await apiFetch(`/api/forum/topics/${topic.id}/posts`, {
        method: 'POST',
        body: {
          content: replyContent.trim(),
          ...(replyToPost ? { replyToPostId: replyToPost.id } : {}),
        },
      });
      setReplyContent('');
      setReplyToPost(null);
      toast.success('回复已发布');
      await reloadTopic(offset);
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleSaveEdit = async (postId: string) => {
    if (!editingContent.trim()) {
      toast.warning('内容不能为空');
      return;
    }
    setSavingEdit(true);
    try {
      await apiFetch(`/api/forum/posts/${postId}`, {
        method: 'PATCH',
        body: { content: editingContent.trim() },
      });
      setEditingPostId(null);
      setEditingContent('');
      toast.success('回复已更新');
      await reloadTopic(offset);
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePost = async (post: PostItem) => {
    try {
      await apiFetch(`/api/forum/posts/${post.id}`, { method: 'DELETE' });
      toast.success('已删除该条回复');
      await reloadTopic(offset);
    } catch (error) {
      toast.danger(getErrorMessage(error));
    }
  };

  const handleTopicAction = async (action: 'pin' | 'unpin' | 'lock' | 'unlock' | 'delete') => {
    try {
      if (action === 'delete' && !staff) {
        await apiFetch(`/api/forum/topics/${topic.id}`, { method: 'DELETE' });
      } else {
        await apiFetch(`/api/forum/topics/${topic.id}/action`, {
          method: 'POST',
          body: { action },
        });
      }
      if (action === 'delete') {
        toast.success('主题已删除');
        router.push(`/forum/${encodeURIComponent(board.slug)}`);
        return;
      }
      toast.success('操作已生效');
      await reloadTopic(offset);
    } catch (error) {
      toast.danger(getErrorMessage(error));
    }
  };

  const handleMoveTopic = async () => {
    if (!targetBoardId || targetBoardId === topic.board_id) {
      setMoveOpen(false);
      return;
    }
    setMoving(true);
    try {
      await apiFetch(`/api/forum/topics/${topic.id}/action`, {
        method: 'POST',
        body: { action: 'move', boardId: targetBoardId },
      });
      const dest = boards.find((b) => b.id === targetBoardId);
      setMoveOpen(false);
      toast.success('主题已移动');
      if (dest) {
        router.push(`/forum/${encodeURIComponent(dest.slug)}/${topic.id}`);
      } else {
        await reloadTopic(offset);
      }
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setMoving(false);
    }
  };

  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Breadcrumbs>
        <Breadcrumbs.Item onPress={() => router.push('/forum')}>论坛</Breadcrumbs.Item>
        <Breadcrumbs.Item onPress={() => router.push(`/forum/${encodeURIComponent(board.slug)}`)}>
          {board.name}
        </Breadcrumbs.Item>
        <Breadcrumbs.Item>{clampExcerpt(topic.title, 28)}</Breadcrumbs.Item>
      </Breadcrumbs>

      {/* 主题标题头 */}
      <header className="border-b border-separator pb-5">
        <div className="flex flex-wrap items-center gap-2">
          {topic.is_pinned ? (
            <Chip size="sm" variant="soft" color="warning">
              <Pin className="size-3" />
              置顶
            </Chip>
          ) : null}
          {topic.is_locked ? (
            <Chip size="sm" variant="tertiary">
              <Lock className="size-3" />
              已锁定
            </Chip>
          ) : null}
          <Link
            href={`/forum/${encodeURIComponent(board.slug)}`}
            className="text-xs font-medium text-accent hover:underline"
          >
            {board.name}
          </Link>
        </div>

        <h1 className="mt-2 text-2xl font-semibold leading-snug tracking-tight text-foreground sm:text-[26px]">
          {topic.title}
        </h1>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Eye className="size-3.5" />
              {topic.view_count} 浏览
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="size-3.5" />
              {topic.reply_count} 回复
            </span>
            <span className="inline-flex items-center gap-1">
              <Share2 className="size-3.5" />
              {shareCount} 分享
            </span>
            <time dateTime={topic.created_at}>{formatDateTime(topic.created_at)}</time>
          </div>

          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="secondary" onPress={() => void handleShare()}>
              <Share2 className="size-3.5" />
              分享
            </Button>

            {staff || isTopicAuthor ? (
              <Dropdown>
                <Dropdown.Trigger aria-label="主题管理操作" className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-field bg-[var(--default)] text-foreground transition-colors hover:bg-[var(--default-hover)] md:h-8 md:w-8">
                  <MoreHorizontal className="size-4" />
                </Dropdown.Trigger>
                <Dropdown.Popover placement="bottom end">
                  <Dropdown.Menu
                    onAction={(key) => {
                      if (key === 'move') setMoveOpen(true);
                      else if (key === 'pin' || key === 'unpin' || key === 'lock' || key === 'unlock' || key === 'delete') {
                        void handleTopicAction(key);
                      }
                    }}
                  >
                    {staff ? (
                      <>
                        <Dropdown.Item id={topic.is_pinned ? 'unpin' : 'pin'} textValue="置顶切换">
                          <Pin className="size-4 shrink-0 text-muted" />
                          <Label>{topic.is_pinned ? '取消置顶' : '置顶主题'}</Label>
                        </Dropdown.Item>
                        <Dropdown.Item id={topic.is_locked ? 'unlock' : 'lock'} textValue="锁定切换">
                          {topic.is_locked ? (
                            <Unlock className="size-4 shrink-0 text-muted" />
                          ) : (
                            <Lock className="size-4 shrink-0 text-muted" />
                          )}
                          <Label>{topic.is_locked ? '解除锁定' : '锁定主题'}</Label>
                        </Dropdown.Item>
                        <Dropdown.Item id="move" textValue="移动版块">
                          <CornerUpLeft className="size-4 shrink-0 text-muted" />
                          <Label>移动到其他版块…</Label>
                        </Dropdown.Item>
                        <Separator />
                      </>
                    ) : null}
                    <Dropdown.Item id="delete" textValue="删除主题" variant="danger">
                      <Trash2 className="size-4 shrink-0" />
                      <Label>删除主题</Label>
                    </Dropdown.Item>
                  </Dropdown.Menu>
                </Dropdown.Popover>
              </Dropdown>
            ) : null}
          </div>
        </div>
      </header>

      {/* 楼层列表（无卡片细分隔线排版） */}
      <section
        className={`divide-y divide-separator border-b border-separator transition-opacity ${
          loadingPage ? 'opacity-60' : ''
        }`}
      >
        {posts.map((post) => {
          const liked = likedIds.has(post.id);
          const authorName = post.authorDisplayName || post.authorUsername || '匿名访客';
          const canEdit = Boolean(auth && post.author_id && post.author_id === auth.user.id);
          const canDelete = Boolean(auth && (staff || (post.author_id && post.author_id === auth.user.id)));
          const quoted = post.reply_to_post_id ? postById.get(post.reply_to_post_id) : undefined;
          const isEditing = editingPostId === post.id;

          return (
            <div key={post.id} id={`post-${post.position}`} className="py-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar
                    name={authorName}
                    avatarPath={post.authorAvatarPath}
                    role={post.authorRole}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {post.authorUsername ? (
                        <Link
                          href={`/users/${encodeURIComponent(post.authorUsername)}`}
                          className="text-sm font-semibold text-foreground hover:text-accent"
                        >
                          {authorName}
                        </Link>
                      ) : (
                        <span className="text-sm font-semibold text-foreground">{authorName}</span>
                      )}
                      <UserBadgeChips
                        role={post.authorRole}
                        level={post.authorLevel}
                        badges={post.authorBadges}
                      />
                    </div>
                    <p className="text-xs text-muted">
                      #{post.position} 楼 · {formatRelativeTime(post.created_at)}
                      {post.edited_at ? ' · 已编辑' : ''}
                    </p>
                  </div>
                </div>
              </div>

              {quoted ? (
                <div className="mt-3 border-l-2 border-accent pl-3 text-xs text-muted">
                  <span className="font-medium text-foreground">
                    回复 #{quoted.position} {quoted.authorDisplayName || quoted.authorUsername || '访客'}：
                  </span>
                  {clampExcerpt(stripMarkdown(quoted.content_md), 90)}
                </div>
              ) : null}

              <div className="mt-4">
                {isEditing ? (
                  <div className="flex flex-col gap-3">
                    <MarkdownEditor
                      value={editingContent}
                      onChange={setEditingContent}
                      rows={5}
                      ariaLabel="编辑回复"
                      allowMediaUpload={Boolean(auth)}
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onPress={() => {
                          setEditingPostId(null);
                          setEditingContent('');
                        }}
                      >
                        取消
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        isDisabled={savingEdit}
                        onPress={() => void handleSaveEdit(post.id)}
                      >
                        {savingEdit ? '保存中…' : '保存修改'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <MarkdownContent content={post.content_md} />
                )}
              </div>

              {!isEditing ? (
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant={liked ? 'secondary' : 'ghost'}
                    className={liked ? 'text-danger' : 'text-muted'}
                    onPress={() => void handleToggleLike(post)}
                  >
                    <Heart className={`size-3.5 ${liked ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">{post.likeCount ?? 0}</span>
                  </Button>
                  {canReply ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted"
                      onPress={() => {
                        setReplyToPost(post);
                        document.getElementById('reply-composer')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                    >
                      <CornerUpLeft className="size-3.5" />
                      引用回复
                    </Button>
                  ) : null}
                  {canEdit ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted"
                      onPress={() => {
                        setEditingPostId(post.id);
                        setEditingContent(post.content_md);
                      }}
                    >
                      <Pencil className="size-3.5" />
                      编辑
                    </Button>
                  ) : null}
                  {canDelete && post.position > 1 ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted hover:text-danger"
                      onPress={() => void handleDeletePost(post)}
                    >
                      <Trash2 className="size-3.5" />
                      删除
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </section>

      {totalPages > 1 ? (
        <div className="flex justify-center">
          <Pagination size="sm">
            <Pagination.Summary>
              第 {page} / {totalPages} 页
            </Pagination.Summary>
            <Pagination.Content>
              <Pagination.Item>
                <Pagination.Previous
                  isDisabled={page <= 1 || loadingPage}
                  onPress={() => void reloadTopic(Math.max(0, (page - 2) * TOPIC_POST_PAGE_SIZE))}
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
                  onPress={() => void reloadTopic(page * TOPIC_POST_PAGE_SIZE)}
                >
                  <span>下一页</span>
                  <Pagination.NextIcon />
                </Pagination.Next>
              </Pagination.Item>
            </Pagination.Content>
          </Pagination>
        </div>
      ) : null}

      {/* 回复编辑区 */}
      <section id="reply-composer" className="pt-2">
        <h2 className="text-base font-semibold tracking-tight">发表回复</h2>
        {topic.is_locked ? (
          <Alert status="default" className="mt-3 rounded-xl shadow-none">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>该主题已被锁定</Alert.Title>
              <Alert.Description>当前不可发表新回复。</Alert.Description>
            </Alert.Content>
          </Alert>
        ) : !canReply ? (
          <Alert status="default" className="mt-3 rounded-xl shadow-none">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>暂不可回复</Alert.Title>
              <Alert.Description>
                {!auth ? (
                  <>
                    请先 <Link href="/login" className="text-accent underline">登录</Link> 后参与讨论。
                  </>
                ) : (
                  '该版块仅允许管理员和站长回复。'
                )}
              </Alert.Description>
            </Alert.Content>
          </Alert>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            {replyToPost ? (
              <div className="flex items-center justify-between gap-2 border-l-2 border-accent pl-3 text-xs text-muted">
                <span className="truncate">
                  正在引用 #{replyToPost.position}{' '}
                  {replyToPost.authorDisplayName || replyToPost.authorUsername || '访客'}：
                  {clampExcerpt(stripMarkdown(replyToPost.content_md), 60)}
                </span>
                <Button size="sm" variant="ghost" onPress={() => setReplyToPost(null)}>
                  取消引用
                </Button>
              </div>
            ) : null}
            <MarkdownEditor
              value={replyContent}
              onChange={setReplyContent}
              rows={5}
              ariaLabel="回复内容"
              allowMediaUpload={Boolean(auth)}
            />
            <div className="flex justify-end">
              <Button
                variant="primary"
                isDisabled={submittingReply}
                onPress={() => void handleSubmitReply()}
              >
                {submittingReply ? '发布中…' : '提交回复'}
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* 移动版块 Modal */}
      <Modal.Backdrop isOpen={moveOpen} onOpenChange={setMoveOpen}>
        <Modal.Container size="sm">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>移动主题至其他版块</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <Select
                fullWidth
                selectedKey={targetBoardId}
                onSelectionChange={(key) => setTargetBoardId(String(key))}
                placeholder="选择目标版块"
              >
                <Label>目标版块</Label>
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    {boards.map((b) => (
                      <ListBox.Item key={b.id} id={b.id} textValue={b.name}>
                        {b.name}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    ))}
                  </ListBox>
                </Select.Popover>
              </Select>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onPress={() => setMoveOpen(false)}>
                取消
              </Button>
              <Button variant="primary" isDisabled={moving} onPress={() => void handleMoveTopic()}>
                {moving ? '移动中…' : '确认移动'}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </article>
  );
}
