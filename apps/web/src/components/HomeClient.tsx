'use client';

import Link from 'next/link';
import { Alert, buttonVariants } from '@heroui/react';
import { ArrowRight, Download, MessageSquare } from 'lucide-react';
import { useApp } from './AppProviders';

interface HomeClientProps {
  announcement: string;
  boardCount: number;
  totalTopics: number;
  topCardCount: number;
  allCardCount: number;
}

export function HomeClient({
  announcement,
  boardCount,
  totalTopics,
  topCardCount,
  allCardCount,
}: HomeClientProps) {
  const { siteConfig, auth } = useApp();
  const noticeText = announcement.trim() || siteConfig.siteNotice.text.trim();

  return (
    <div className="flex flex-1 flex-col">
      {noticeText ? (
        <div className="pt-6">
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
        </div>
      ) : null}

      {/* 门户首屏 */}
      <section className="relative flex flex-1 flex-col items-center justify-center overflow-hidden py-16 text-center sm:py-24 lg:py-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-full"
          style={{
            background:
              'radial-gradient(60% 70% at 50% 0%, color-mix(in oklab, var(--accent) 8%, transparent), transparent 72%)',
          }}
        />
        <img
          src="/logo.png"
          alt={siteConfig.name}
          className="size-16 rounded-2xl object-cover ring-1 ring-separator/80 sm:size-20"
        />
        <h1 className="mt-6 text-5xl font-semibold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-6xl lg:text-7xl">
          {siteConfig.name}
        </h1>
        <p className="mt-5 text-lg tracking-wide text-muted sm:text-xl">
          {siteConfig.tagline}
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/forum"
            className={buttonVariants({ variant: 'primary', size: 'lg', className: 'px-6' })}
          >
            <MessageSquare className="size-4.5" />
            进入论坛
          </Link>
          <Link
            href="/downloads"
            className={buttonVariants({ variant: 'secondary', size: 'lg', className: 'px-6' })}
          >
            <Download className="size-4.5" />
            资源下载
          </Link>
          <Link
            href={auth ? '/dashboard' : '/login'}
            className={buttonVariants({ variant: 'outline', size: 'lg', className: 'px-6' })}
          >
            {auth ? '个人中心' : '登录'}
          </Link>
        </div>
      </section>

      {/* 双柱主入口 */}
      <section
        aria-label="主要入口"
        className="grid grid-cols-1 divide-y divide-separator border-t border-separator md:grid-cols-2 md:divide-x md:divide-y-0"
      >
        <Link
          href="/forum"
          className="group flex items-end justify-between gap-6 py-10 transition-colors hover:bg-surface-secondary/35 md:py-12 md:pr-12"
        >
          <div className="min-w-0">
            <span className="font-mono text-xs tracking-wider text-muted tabular-nums">01</span>
            <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground sm:text-[26px]">
              社区论坛
            </h2>
            <p className="mt-2 text-sm text-muted tabular-nums">
              {boardCount} 个版块 · {totalTopics} 篇主题
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-muted transition-colors group-hover:text-accent">
            <span>进入</span>
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          href="/downloads"
          className="group flex items-end justify-between gap-6 py-10 transition-colors hover:bg-surface-secondary/35 md:py-12 md:pl-12"
        >
          <div className="min-w-0">
            <span className="font-mono text-xs tracking-wider text-muted tabular-nums">02</span>
            <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground sm:text-[26px]">
              资源下载
            </h2>
            <p className="mt-2 text-sm text-muted tabular-nums">
              {topCardCount} 个目录 · {allCardCount} 项内容
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-muted transition-colors group-hover:text-accent">
            <span>浏览</span>
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      </section>
    </div>
  );
}
