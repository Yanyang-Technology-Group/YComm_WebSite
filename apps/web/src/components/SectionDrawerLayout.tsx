'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Button, Drawer, Separator } from '@heroui/react';
import { ExternalLink, PanelLeftClose, PanelLeftOpen } from 'lucide-react';

export interface DrawerSectionItem {
  id: string;
  label: string;
  icon: ReactNode;
  count?: number;
  hidden?: boolean;
}

export interface DrawerLinkItem {
  href: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  external?: boolean;
}

interface SectionDrawerLayoutProps {
  title: string;
  activeId: string;
  items: DrawerSectionItem[];
  links?: DrawerLinkItem[];
  onSelect: (id: string) => void;
  topHeader?: ReactNode;
  toolbarExtra?: ReactNode;
  children: ReactNode;
}

export function SectionDrawerLayout({
  title,
  activeId,
  items,
  links,
  onSelect,
  topHeader,
  toolbarExtra,
  children,
}: SectionDrawerLayoutProps) {
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleItems = items.filter((item) => !item.hidden);
  const activeItem = visibleItems.find((item) => item.id === activeId) ?? visibleItems[0];

  const renderNavList = (onDone?: () => void) => (
    <div className="flex flex-col gap-4">
      <nav aria-label={`${title}导航`} className="flex flex-col gap-0.5">
        {visibleItems.map((item) => {
          const active = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                onDone?.();
              }}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                active
                  ? 'bg-surface-secondary font-medium text-foreground'
                  : 'text-muted hover:bg-surface-secondary/60 hover:text-foreground'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>
              {item.count !== undefined ? (
                <span className="shrink-0 text-xs text-muted tabular-nums">{item.count}</span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {links && links.length > 0 ? (
        <>
          <Separator />
          <div className="flex flex-col gap-0.5">
            {links.map((link) => {
              const cls = `flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                link.active
                  ? 'bg-surface-secondary font-medium text-foreground'
                  : 'text-muted hover:bg-surface-secondary/60 hover:text-foreground'
              }`;
              if (link.external) {
                return (
                  <a
                    key={link.href}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onDone}
                    className={cls}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0">{link.icon}</span>
                      <span className="truncate whitespace-nowrap">{link.label}</span>
                    </span>
                    <ExternalLink className="size-3.5 shrink-0 text-muted" />
                  </a>
                );
              }
              return (
                <Link key={link.href} href={link.href} onClick={onDone} className={cls}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0">{link.icon}</span>
                    <span className="truncate whitespace-nowrap">{link.label}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {topHeader}

      <div className="flex gap-8">
        {desktopOpen ? (
          <aside className="hidden w-52 shrink-0 border-r border-separator pr-5 lg:block">
            <div className="sticky top-20 flex flex-col gap-4">
              <p className="px-2.5 text-xs font-semibold text-muted">{title}</p>
              {renderNavList()}
            </div>
          </aside>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-separator pb-3.5">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                className="hidden shrink-0 lg:inline-flex"
                aria-label={desktopOpen ? '收起导航栏' : '展开导航栏'}
                onPress={() => setDesktopOpen((open) => !open)}
              >
                {desktopOpen ? (
                  <PanelLeftClose className="size-4" />
                ) : (
                  <PanelLeftOpen className="size-4" />
                )}
              </Button>

              <Button
                size="sm"
                variant="secondary"
                className="shrink-0 lg:hidden"
                onPress={() => setMobileOpen(true)}
              >
                <PanelLeftOpen className="size-4" />
                <span>菜单</span>
              </Button>

              <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">
                {activeItem?.label ?? title}
              </h1>
            </div>

            {toolbarExtra ? <div className="flex shrink-0 items-center gap-2">{toolbarExtra}</div> : null}
          </div>

          <div className="min-w-0">{children}</div>
        </div>
      </div>

      <Drawer.Backdrop variant="opaque" isOpen={mobileOpen} onOpenChange={setMobileOpen}>
        <Drawer.Content placement="left">
          <Drawer.Dialog className="w-64 max-w-[82vw] bg-overlay">
            <Drawer.CloseTrigger />
            <Drawer.Header>
              <Drawer.Heading className="text-base">{title}</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body>{renderNavList(() => setMobileOpen(false))}</Drawer.Body>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </div>
  );
}
