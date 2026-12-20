'use client';

import Link from 'next/link';
import { Alert, Button } from '@heroui/react';
import { ArrowRight, Download, Folder, MessageSquare, Pin } from 'lucide-react';
import { formatRelativeTime } from '../lib/format';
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
  const { siteConfig, auth } = useApp();
  const totalTopics = boards.reduce((sum, b) => sum + (b.topic_count ?? 0), 0);
  const noticeText = announcement.trim() || siteConfig.siteNotice.text.trim();

  return (
    <div className="flex flex-col gap-10">
      {noticeText ? (
        <Alert status="accent" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>公告</Alert.Title>
            <Alert.Description>
              {noticeText}
              {!announcement.trim() && siteConfig.siteNotice.href ? (
                <Link
                  href={siteConfig.siteNotice.href}
                  className="ml-2 font-medium text-accent underline"
                >
                  详情
                </Link>
              ) : null}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      {/* 门户首屏 */}
      <section className="flex flex-col items-center border-b border-separator py-10 text-center sm:py-16">
        <img
          src="/logo.png"
          alt={siteConfig.name}
          className="size-12 rounded-xl object-cover"
        />
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          {siteConfig.name}
        </h1>
        <p className="mt-2 text-sm text-muted sm:text-[15px]">{siteConfig.tagline}</p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link href="/forum">
            <Button variant="primary">
              <MessageSquare className="size-4" />
              进入论坛
            </Button>
          </Link>
          <Link href="/downloads">
            <Button variant="secondary">
              <Download className="size-4" />
              资源下载
            </Button>
          </Link>
          <Link href={auth ? '/dashboard' : '/login'}>
            <Button variant="ghost">{auth ? '个人中心' : '登录'}</Button>
          </Link>
        </div>

        <p className="mt-6 text-xs text-muted tabular-nums">
          {boards.length} 个版块 · {totalTopics} 篇主题 · {topCards.length} 个下载目录
        </p>
      </section>

      {/* 双栏入口目录 */}
      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <section>
          <div className="flex items-center justify-between border-b border-separator pb-2.5">
            <h2 className="text-sm font-semibold text-foreground">论坛版块</h2>
            <Link
              href="/forum"
              className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-foreground"
            >
              全部
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {boards.length === 0 ? (
            <p className="py-6 text-sm text-muted">暂无版块</p>
          ) : (
            <div className="divide-y divide-separator border-b border-separator">
              {boards.slice(0, 6).map((board) => (
                <Link
                  key={board.id}
                  href={`/forum/${encodeURIComponent(board.slug)}`}
                  className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-sm transition-colors hover:bg-surface-secondary/60"
                >
                  <span className="truncate font-medium text-foreground">{board.name}</span>
                  <span className="shrink-0 text-xs text-muted tabular-nums">
                    {board.topic_count ?? 0}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="flex items-center justify-between border-b border-separator pb-2.5">
            <h2 className="text-sm font-semibold text-foreground">下载目录</h2>
            <Link
              href="/downloads"
              className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-foreground"
            >
              全部
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {topCards.length === 0 ? (
            <p className="py-6 text-sm text-muted">暂无目录</p>
          ) : (
            <div className="divide-y divide-separator border-b border-separator">
              {topCards.slice(0, 6).map((card) => (
                <Link
                  key={card.id}
                  href={`/downloads/card/${card.id}`}
                  className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-sm transition-colors hover:bg-surface-secondary/60"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {card.kind === 'redirect' ? (
                      <Download className="size-3.5 shrink-0 text-accent" />
                    ) : (
                      <Folder className="size-3.5 shrink-0 text-muted" />
                    )}
                    <span className="truncate font-medium text-foreground">{card.title}</span>
                  </span>
                  <ArrowRight className="size-3.5 shrink-0 text-muted" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 近期主题（极简 5 条单行列表） */}
      {recentTopics.length > 0 ? (
        <section>
          <div className="flex items-center justify-between border-b border-separator pb-2.5">
            <h2 className="text-sm font-semibold text-foreground">近期主题</h2>
            <Link
              href="/forum"
              className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-foreground"
            >
              进入论坛
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-separator border-b border-separator">
            {recentTopics.slice(0, 5).map(({ boardSlug, boardName, topic }) => (
              <Link
                key={topic.id}
                href={`/forum/${encodeURIComponent(boardSlug)}/${topic.id}`}
                className="-mx-2 flex flex-col gap-1 rounded-lg px-2 py-3 transition-colors hover:bg-surface-secondary/60 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  {topic.is_pinned ? (
                    <Pin className="size-3.5 shrink-0 text-warning" />
                  ) : null}
                  <span className="truncate font-medium text-foreground">{topic.title}</span>
                </span>
                <span className="flex shrink-0 items-center gap-3 text-xs text-muted tabular-nums">
                  <span>{boardName}</span>
                  <time dateTime={topic.created_at}>
                    {formatRelativeTime(topic.created_at)}
                  </time>
                  <span>{topic.reply_count} 回复</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
