import Link from 'next/link';
import { buttonVariants } from '@heroui/react';
import { serverApiGet } from '../../../../lib/server-api';
import type { BoardItem, PostItem, TopicItem } from '../../../../lib/types';
import { TopicDetailClient } from '../../../../components/TopicDetailClient';

export const dynamic = 'force-dynamic';

export default async function TopicDetailPage(props: {
  params: Promise<{ slug: string; topicId: string }>;
  searchParams: Promise<{ offset?: string }>;
}) {
  const { slug, topicId } = await props.params;
  const { offset: rawOffset } = await props.searchParams;
  const offset = Math.max(0, Number.parseInt(rawOffset ?? '0', 10) || 0);

  const [boardsRes, detailRes] = await Promise.all([
    serverApiGet<{ boards: BoardItem[] }>('/api/forum/boards'),
    serverApiGet<{
      topic: TopicItem;
      posts: PostItem[];
      likedPostIds: string[];
      counts: { shares: number };
    }>(`/api/forum/topics/${encodeURIComponent(topicId)}?offset=${offset}`),
  ]);

  const board = boardsRes?.boards.find((b) => b.slug === slug);

  if (!detailRes || !board) {
    return (
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="text-xl font-semibold">主题不存在或暂不可访问</h1>
        <p className="text-sm text-muted">
          该主题可能已被删除，或需要登录后查看。
        </p>
        <div className="flex gap-2">
          <Link
            href="/forum"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            返回论坛
          </Link>
          <Link
            href="/login"
            className={buttonVariants({ variant: 'primary', size: 'sm' })}
          >
            去登录
          </Link>
        </div>
      </div>
    );
  }

  return (
    <TopicDetailClient
      board={board}
      initialTopic={detailRes.topic}
      initialPosts={detailRes.posts ?? []}
      initialLikedPostIds={detailRes.likedPostIds ?? []}
      initialShares={detailRes.counts?.shares ?? 0}
      initialOffset={offset}
    />
  );
}
