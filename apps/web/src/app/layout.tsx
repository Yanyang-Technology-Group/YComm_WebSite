import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import './globals.css';
import { getPublicSiteConfig, serverApiGet } from '../lib/server-api';
import { THEME_INIT_SCRIPT } from '../lib/theme';
import type { BoardItem, DownloadCategoryItem, PublicSiteConfig } from '../lib/types';
import { AppProviders } from '../components/AppProviders';
import { AppShell } from '../components/AppShell';
import { CopyrightLine, FooterCopyright } from '../components/FooterCopyright';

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
  const [boardsRes, categoriesRes, oauthRes] = await Promise.all([
    serverApiGet<{ boards: BoardItem[] }>('/api/forum/boards'),
    serverApiGet<{ categories: DownloadCategoryItem[] }>('/api/downloads/categories'),
    serverApiGet<{ providers: PublicSiteConfig['oauthProviders'] }>('/api/auth/oauth/providers'),
  ]);

  return (
    <html lang="zh-CN" data-accent="azure" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <AppProviders
          config={oauthRes ? { ...config, oauthProviders: oauthRes.providers } : config}
          initialBoards={boardsRes?.boards ?? []}
          initialCategories={categoriesRes?.categories ?? []}
        >
          <AppShell copyright={<Suspense fallback={<CopyrightLine />}><FooterCopyright /></Suspense>}>
            {children}
          </AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
