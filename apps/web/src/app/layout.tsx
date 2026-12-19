import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { getPublicSiteConfig, serverApiGet } from '../lib/server-api';
import { THEME_INIT_SCRIPT } from '../lib/theme';
import type { BoardItem, DownloadCategoryItem } from '../lib/types';
import { AppProviders } from '../components/AppProviders';
import { AppShell } from '../components/AppShell';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const config = getPublicSiteConfig();
  return {
    title: {
      default: `${config.name} — ${config.tagline}`,
      template: `%s · ${config.name}`,
    },
    description: config.description,
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const config = getPublicSiteConfig();
  const [boardsRes, categoriesRes] = await Promise.all([
    serverApiGet<{ boards: BoardItem[] }>('/api/forum/boards'),
    serverApiGet<{ categories: DownloadCategoryItem[] }>('/api/downloads/categories'),
  ]);

  return (
    <html lang="zh-CN" data-accent="azure" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <AppProviders
          config={config}
          initialBoards={boardsRes?.boards ?? []}
          initialCategories={categoriesRes?.categories ?? []}
        >
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
