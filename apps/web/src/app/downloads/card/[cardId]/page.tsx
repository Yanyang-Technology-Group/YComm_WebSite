import Link from 'next/link';
import { buttonVariants } from '@heroui/react';
import { DEFAULT_PAGE_SIZE } from '../../../../lib/constants';
import { serverApiGet } from '../../../../lib/server-api';
import type {
  DownloadCardItem,
  DownloadCategoryItem,
  DownloadResourceListItem,
} from '../../../../lib/types';
import { DownloadsClient } from '../../../../components/DownloadsClient';

export const dynamic = 'force-dynamic';

export default async function DownloadCardPage(props: {
  params: Promise<{ cardId: string }>;
}) {
  const { cardId } = await props.params;
  const [cardsRes, categoriesRes] = await Promise.all([
    serverApiGet<{ cards: DownloadCardItem[] }>('/api/downloads/cards'),
    serverApiGet<{ categories: DownloadCategoryItem[] }>('/api/downloads/categories'),
  ]);

  const cards = cardsRes?.cards ?? [];
  const activeCard = cards.find((card) => card.id === cardId);
  if (!activeCard) {
    return (
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="text-xl font-semibold">下载目录不存在或无权访问</h1>
        <p className="text-sm text-muted">请确认链接是否正确，或先登录后再试。</p>
        <Link
          href="/downloads"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          返回下载区
        </Link>
      </div>
    );
  }

  const resourcesRes =
    activeCard.kind === 'resources'
      ? await serverApiGet<{ resources: DownloadResourceListItem[]; total: number }>(
          `/api/downloads/resources?offset=0&limit=${DEFAULT_PAGE_SIZE}`,
        )
      : null;

  return (
    <DownloadsClient
      cards={cards}
      categories={categoriesRes?.categories ?? []}
      initialResources={resourcesRes?.resources ?? []}
      initialTotal={resourcesRes?.total ?? 0}
      activeCardId={cardId}
    />
  );
}
