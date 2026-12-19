import { DEFAULT_PAGE_SIZE } from '../../lib/constants';
import { serverApiGet } from '../../lib/server-api';
import type {
  DownloadCardItem,
  DownloadCategoryItem,
  DownloadResourceListItem,
} from '../../lib/types';
import { DownloadsClient } from '../../components/DownloadsClient';

export const dynamic = 'force-dynamic';

export default async function DownloadsPage(props: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await props.searchParams;
  const [cardsRes, categoriesRes] = await Promise.all([
    serverApiGet<{ cards: DownloadCardItem[] }>('/api/downloads/cards'),
    serverApiGet<{ categories: DownloadCategoryItem[] }>('/api/downloads/categories'),
  ]);

  const categories = categoriesRes?.categories ?? [];
  const activeCategory = category ? categories.find((c) => c.slug === category) : undefined;
  const resourcesUrl = `/api/downloads/resources?offset=0&limit=${DEFAULT_PAGE_SIZE}${
    activeCategory ? `&categoryId=${encodeURIComponent(activeCategory.id)}` : ''
  }`;
  const resourcesRes = await serverApiGet<{
    resources: DownloadResourceListItem[];
    total: number;
  }>(resourcesUrl);

  return (
    <DownloadsClient
      cards={cardsRes?.cards ?? []}
      categories={categories}
      initialResources={resourcesRes?.resources ?? []}
      initialTotal={resourcesRes?.total ?? 0}
      initialCategorySlug={activeCategory?.slug ?? null}
    />
  );
}
