'use client';

import Link from 'next/link';
import { Alert, Button, Chip, Separator } from '@heroui/react';
import {
  ArrowRight,
  Download,
  Eye,
  Folder,
  Lock,
  MessageSquare,
  Pin,
} from 'lucide-react';
import { VISIBILITY_LABELS } from '../lib/constants';
import { clampExcerpt, formatRelativeTime } from '../lib/format';
import { stripMarkdown } from '../lib/markdown';
import type { BoardItem, DownloadCardItem, TopicItem } from '../lib/types';
import { useApp } from './AppProviders';

export interface HomeTopicEntry {
  boardSlug: string;
  boardName: string;
  topic: TopicItem;
}

interface HomeClientProps {
  announcement: string;
  boards: BoardItem[];
  recentTopics: HomeTopicEntry[];
  topCards: DownloadCardItem[];
}

export function HomeClient({ announcement, boards, recentTopics, topCards }: HomeClientProps) {
  const { siteConfig } = useApp();
  const totalTopics = boards.reduce((sum, b) => sum + (b.topic_count ?? 0), 0);
  const totalPosts = boards.reduce((sum, b) => sum + (b.post_count ?? 0), 0);
  const noticeText = announcement.trim() || siteConfig.siteNotice.text.trim();

  return (
    <div className="flex flex-col gap-8">
      {/* 站点公告横幅（无阴影扁平样式） */}
      {noticeText ? (
        <Alert status="accent" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>社区公告</Alert.Title>
            <Alert.Description>
              {noticeText}
              {!announcement.trim() && siteConfig.siteNotice.href ? (
                <Link
                  href={siteConfig.siteNotice.href}
                  className="ml-2 font-medium text-accent underline"
                >
                  查看详情
                </Link>
              ) : null}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      {/* 无卡片扁平编辑头图 + 核心指标 */}
      <section className="border-b border-separator pb-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {siteConfig.name}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted sm:text-[15px]">
              {siteConfig.description}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/forum">
              <Button variant="primary" size="sm">
                <MessageSquare className="size-4" />
                浏览论坛
              </Button>
            </Link>
            <Link href="/downloads">
              <Button variant="secondary" size="sm">
                <Download className="size-4" />
                前往下载区
              </Button>
            </Link>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-separator pt-5 sm:grid-cols-4">
          <div>
            <dt className="text-xs text-muted">活跃版块</dt>
            <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
              {boards.length}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">社区主题</dt>
            <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
              {totalTopics}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">累计回复与帖子</dt>
            <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
              {totalPosts}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">置顶下载目录</dt>
            <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
              {topCards.length}
            </dd>
          </div>
        </dl>
      </section>

      {/* 8:4 无框分栏：左侧最新讨论流，右侧下载目录与版块列表 */}
      <div className="grid grid-cols-1 gap-10 xl:grid-cols-12">
        <section className="flex flex-col xl:col-span-8">
          <div className="flex items-center justify-between pb-3 border-b border-separator">
            <h2 className="text-base font-semibold tracking-tight">最新讨论</h2>
            <Link
              href="/forum"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              全部版块
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {recentTopics.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted">
              暂未发布任何公开主题，前往版块发布第一条讨论吧。
            </div>
          ) : (
            <div className="divide-y divide-separator border-b border-separator">
              {recentTopics.map(({ boardSlug, boardName, topic }) => {
                const excerpt = topic.preview?.firstPost?.contentExcerpt
                  ? clampExcerpt(stripMarkdown(topic.preview.firstPost.contentExcerpt), 110)
                  : '';
                const authorName =
                  topic.authorDisplayName ||
                  topic.authorUsername ||
                  topic.preview?.firstPost?.authorDisplayName ||
                  '匿名成员';
                return (
                  <article key={topic.id} className="py-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Link
                        href={`/forum/${boardSlug}`}
                        className="font-medium text-accent hover:underline"
                      >
                        {boardName}
                      </Link>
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
                      <span>·</span>
                      <span>{authorName}</span>
                      <span>·</span>
                      <time dateTime={topic.created_at}>
                        {formatRelativeTime(topic.created_at)}
                      </time>
                    </div>

                    <Link
                      href={`/forum/${boardSlug}/${topic.id}`}
                      className="mt-1.5 block text-[15px] font-semibold tracking-tight text-foreground transition-colors hover:text-accent"
                    >
                      {topic.title}
                    </Link>

                    {excerpt ? (
                      <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted">
                        {excerpt}
                      </p>
                    ) : null}

                    <div className="mt-2.5 flex items-center gap-4 text-xs text-muted tabular-nums">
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
        </section>

        <aside className="flex flex-col gap-8 xl:col-span-4 xl:border-l xl:border-separator xl:pl-8">
          <section>
            <div className="flex items-center justify-between border-b border-separator pb-3">
              <h2 className="text-base font-semibold tracking-tight">精选下载目录</h2>
              <Link
                href="/downloads"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                全部
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
            {topCards.length === 0 ? (
              <p className="py-6 text-sm text-muted">暂无可见下载目录</p>
            ) : (
              <div className="divide-y divide-separator border-b border-separator">
                {topCards.slice(0, 8).map((card) => (
                  <Link
                    key={card.id}
                    href={`/downloads/card/${card.id}`}
                    className="flex items-start justify-between gap-3 py-3 transition-colors hover:bg-surface-secondary/50 -mx-2 px-2 rounded-lg"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {card.kind === 'redirect' ? (
                          <Download className="size-3.5 shrink-0 text-accent" />
                        ) : (
                          <Folder className="size-3.5 shrink-0 text-muted" />
                        )}
                        <span className="truncate text-sm font-medium text-foreground">
                          {card.title}
                        </span>
                      </div>
                      {card.subtitle ? (
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted">{card.subtitle}</p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[11px] text-muted">
                      {VISIBILITY_LABELS[card.visibility] ?? card.visibility}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <Separator className="xl:hidden" />

          <section>
            <div className="flex items-center justify-between border-b border-separator pb-3">
              <h2 className="text-base font-semibold tracking-tight">版块目录</h2>
            </div>
            <div className="divide-y divide-separator border-b border-separator">
              {boards.map((board) => (
                <Link
                  key={board.id}
                  href={`/forum/${board.slug}`}
                  className="block py-3 transition-colors hover:bg-surface-secondary/50 -mx-2 px-2 rounded-lg"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-foreground">
                      {board.name}
                    </span>
                    <span className="shrink-0 text-xs text-muted tabular-nums">
                      {board.topic_count} 主题
                    </span>
                  </div>
                  {board.description ? (
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted">{board.description}</p>
                  ) : null}
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
