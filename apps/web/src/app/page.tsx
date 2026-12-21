import { serverApiGet } from '../lib/server-api';
import type { BoardItem, DownloadCardItem, TopicItem } from '../lib/types';
import { HomeClient, type HomeTopicEntry } from '../components/HomeClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [boardsRes, cardsRes, siteSettingsRes] = await Promise.all([
    serverApiGet<{ boards: BoardItem[] }>('/api/forum/boards'),
    serverApiGet<{ cards: DownloadCardItem[] }>('/api/downloads/cards'),
    serverApiGet<{ announcement: string }>('/api/site-settings'),
  ]);

  const boards = boardsRes?.boards ?? [];
  const allCards = cardsRes?.cards ?? [];
  const topCards = allCards.filter((card) => !card.parentId).sort((a, b) => a.position - b.position);

  const topicLists = await Promise.all(
    boards.slice(0, 6).map(async (board) => {
      const res = await serverApiGet<{ topics: TopicItem[]; total: number }>(
        `/api/forum/boards/${encodeURIComponent(board.slug)}/topics?limit=5`,
      );
      return (res?.topics ?? []).map((topic) => ({
        boardSlug: board.slug,
        boardName: board.name,
        topic,
      }));
    }),
  );

  const recentTopics: HomeTopicEntry[] = topicLists
    .flat()
    .sort((a, b) => {
      if (a.topic.is_pinned !== b.topic.is_pinned) return a.topic.is_pinned ? -1 : 1;
      return new Date(b.topic.created_at).getTime() - new Date(a.topic.created_at).getTime();
    })
    .slice(0, 5);

  return (
    <HomeClient
      announcement={siteSettingsRes?.announcement ?? ''}
      boards={boards}
      recentTopics={recentTopics}
      topCards={topCards}
    />
  );
}
