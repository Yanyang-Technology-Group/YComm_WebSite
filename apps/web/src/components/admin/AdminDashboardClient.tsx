'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Spinner, Tabs } from '@heroui/react';
import { Mail, ShieldCheck } from 'lucide-react';
import { isStaff } from '../../lib/format';
import { useApp } from '../AppProviders';
import { ApiKeysPanel } from './ApiKeysPanel';
import { AuditLogsPanel } from './AuditLogsPanel';
import { BoardsPanel } from './BoardsPanel';
import { CardsResourcesPanel } from './CardsResourcesPanel';
import { InvitesPanel } from './InvitesPanel';
import { ModerationPanel } from './ModerationPanel';
import { SettingsPanel } from './SettingsPanel';
import { UsersBadgesPanel } from './UsersBadgesPanel';

export function AdminDashboardClient() {
  const { auth, authLoading } = useApp();
  const [tab, setTab] = useState('moderation');

  if (authLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (!auth || !isStaff(auth.user.role)) {
    return (
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="text-xl font-semibold">需要管理员权限</h1>
        <p className="text-sm text-muted">只有管理员或站长可以访问综合管理后台。</p>
        <div className="flex gap-2">
          <Link href="/">
            <Button variant="secondary" size="sm">返回首页</Button>
          </Link>
          {!auth ? (
            <Link href="/login">
              <Button variant="primary" size="sm">去登录</Button>
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  const isOwner = auth.user.role === 'owner';

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 border-b border-separator pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-accent" />
            <h1 className="text-2xl font-semibold tracking-tight">管理后台</h1>
          </div>
          <p className="mt-1.5 text-sm text-muted">
            统一扁平工作台：审核、用户与徽章、版块、下载目录、注册码、站点配置、密钥与审计日志。
          </p>
        </div>
        <Link href="/admin/mail">
          <Button size="sm" variant="secondary">
            <Mail className="size-4" />
            前往邮件中心
          </Button>
        </Link>
      </header>

      <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
        <Tabs.ListContainer>
          <Tabs.List aria-label="管理模块">
            <Tabs.Tab id="moderation">待审队列<Tabs.Indicator /></Tabs.Tab>
            <Tabs.Tab id="users">用户与徽章<Tabs.Indicator /></Tabs.Tab>
            <Tabs.Tab id="boards">论坛版块<Tabs.Indicator /></Tabs.Tab>
            <Tabs.Tab id="cards">下载卡片与资源<Tabs.Indicator /></Tabs.Tab>
            <Tabs.Tab id="invites">注册码管理<Tabs.Indicator /></Tabs.Tab>
            <Tabs.Tab id="settings">站点设置与违禁词<Tabs.Indicator /></Tabs.Tab>
            {isOwner ? (
              <Tabs.Tab id="api-keys">开放 API 密钥<Tabs.Indicator /></Tabs.Tab>
            ) : null}
            <Tabs.Tab id="audit">审计日志<Tabs.Indicator /></Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel id="moderation" className="pt-5"><ModerationPanel /></Tabs.Panel>
        <Tabs.Panel id="users" className="pt-5"><UsersBadgesPanel /></Tabs.Panel>
        <Tabs.Panel id="boards" className="pt-5"><BoardsPanel /></Tabs.Panel>
        <Tabs.Panel id="cards" className="pt-5"><CardsResourcesPanel /></Tabs.Panel>
        <Tabs.Panel id="invites" className="pt-5"><InvitesPanel /></Tabs.Panel>
        <Tabs.Panel id="settings" className="pt-5"><SettingsPanel /></Tabs.Panel>
        {isOwner ? (
          <Tabs.Panel id="api-keys" className="pt-5"><ApiKeysPanel /></Tabs.Panel>
        ) : null}
        <Tabs.Panel id="audit" className="pt-5"><AuditLogsPanel /></Tabs.Panel>
      </Tabs>
    </div>
  );
}
