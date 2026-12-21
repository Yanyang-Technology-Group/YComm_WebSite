import { serverApiGet } from '../lib/server-api';
import type { BoardItem, DownloadCardItem } from '../lib/types';
import { HomeClient } from '../components/HomeClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [boardsRes, cardsRes, siteSettingsRes] = await Promise.all([
    serverApiGet<{ boards: BoardItem[] }>('/api/forum/boards'),
    serverApiGet<{ cards: DownloadCardItem[] }>('/api/downloads/cards'),
    serverApiGet<{ announcement: string }>('/api/site-settings'),
  ]);

  const boards = boardsRes?.boards ?? [];
  const allCards = cardsRes?.cards ?? [];
  const topCardCount = allCards.filter((card) => !card.parentId).length;
  const totalTopics = boards.reduce((sum, b) => sum + (b.topic_count ?? 0), 0);

  return (
    <HomeClient
      announcement={siteSettingsRes?.announcement ?? ''}
      boardCount={boards.length}
      totalTopics={totalTopics}
      topCardCount={topCardCount}
      allCardCount={allCards.length}
    />
  );
}
