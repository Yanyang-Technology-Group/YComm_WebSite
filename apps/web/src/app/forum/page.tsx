import Link from 'next/link';
import { Chip } from '@heroui/react';
import { ArrowRight, Lock, MessageSquare } from 'lucide-react';
import { VISIBILITY_LABELS } from '../../lib/constants';
import { serverApiGet } from '../../lib/server-api';
import type { BoardItem } from '../../lib/types';

export const dynamic = 'force-dynamic';

export default async function ForumIndexPage() {
  const res = await serverApiGet<{ boards: BoardItem[] }>('/api/forum/boards');
  const boards = res?.boards ?? [];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-baseline justify-between border-b border-separator pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">论坛</h1>
        <span className="text-xs text-muted tabular-nums">{boards.length} 个版块</span>
      </header>

      {boards.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted">
          当前没有可访问的论坛版块。如果你还未登录，请先登录后查看受限版块。
        </div>
      ) : (
        <div className="divide-y divide-separator border-b border-separator">
          {boards.map((board) => (
            <Link
              key={board.id}
              href={`/forum/${encodeURIComponent(board.slug)}`}
              className="group flex flex-col gap-3 py-5 transition-colors hover:bg-surface-secondary/40 -mx-3 px-3 rounded-xl sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {board.posting_policy === 'staff' ? (
                    <Lock className="size-4 shrink-0 text-muted" />
                  ) : (
                    <MessageSquare className="size-4 shrink-0 text-accent" />
                  )}
                  <h2 className="text-base font-semibold tracking-tight group-hover:text-accent">
                    {board.name}
                  </h2>
                  <Chip size="sm" variant="soft" color="default">
                    {VISIBILITY_LABELS[board.policy?.visibility ?? 'public'] ?? '公开'}
                  </Chip>
                  {board.posting_policy === 'staff' ? (
                    <Chip size="sm" variant="soft" color="warning">
                      仅管理员可发帖
                    </Chip>
                  ) : null}
                </div>
                {board.description ? (
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{board.description}</p>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-6 text-xs text-muted tabular-nums">
                <div className="text-right">
                  <span className="block text-sm font-semibold text-foreground">
                    {board.topic_count ?? 0}
                  </span>
                  <span>主题</span>
                </div>
                <div className="text-right">
                  <span className="block text-sm font-semibold text-foreground">
                    {board.post_count ?? 0}
                  </span>
                  <span>帖子</span>
                </div>
                <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
