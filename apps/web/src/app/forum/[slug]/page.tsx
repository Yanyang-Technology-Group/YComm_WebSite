import Link from 'next/link';
import { buttonVariants } from '@heroui/react';
import { DEFAULT_PAGE_SIZE } from '../../../lib/constants';
import { serverApiGet } from '../../../lib/server-api';
import type { BoardItem, TopicItem } from '../../../lib/types';
import { ForumBoardClient } from '../../../components/ForumBoardClient';

export const dynamic = 'force-dynamic';

export default async function ForumBoardPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ offset?: string }>;
}) {
  const { slug } = await props.params;
  const { offset: rawOffset } = await props.searchParams;
  const offset = Math.max(0, Number.parseInt(rawOffset ?? '0', 10) || 0);

  const boardsRes = await serverApiGet<{ boards: BoardItem[] }>('/api/forum/boards');
  const board = boardsRes?.boards.find((b) => b.slug === slug);

  if (!board) {
    return (
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="text-xl font-semibold">版块不存在或暂不可访问</h1>
        <p className="text-sm text-muted">
          该版块可能需要登录、绑定注册码或更高权限后查看。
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

  const topicsRes = await serverApiGet<{ topics: TopicItem[]; total: number }>(
    `/api/forum/boards/${encodeURIComponent(slug)}/topics?offset=${offset}&limit=${DEFAULT_PAGE_SIZE}`,
  );

  return (
    <ForumBoardClient
      board={board}
      initialTopics={topicsRes?.topics ?? []}
      initialTotal={topicsRes?.total ?? 0}
      initialOffset={offset}
    />
  );
}
