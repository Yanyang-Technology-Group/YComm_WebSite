'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { buttonVariants, Spinner } from '@heroui/react';
import {
  FileText,
  FolderKanban,
  KeyRound,
  LayoutGrid,
  Mail,
  Settings,
  ShieldAlert,
  Ticket,
  Users,
} from 'lucide-react';
import { isStaff } from '../../lib/format';
import { useApp } from '../AppProviders';
import { SectionDrawerLayout, type DrawerSectionItem } from '../SectionDrawerLayout';
import { ApiKeysPanel } from './ApiKeysPanel';
import { AuditLogsPanel } from './AuditLogsPanel';
import { BoardsPanel } from './BoardsPanel';
import { CardsResourcesPanel } from './CardsResourcesPanel';
import { InvitesPanel } from './InvitesPanel';
import { ModerationPanel } from './ModerationPanel';
import { SettingsPanel } from './SettingsPanel';
import { SiteIntegrationsPanel } from './SiteIntegrationsPanel';
import { UsersBadgesPanel } from './UsersBadgesPanel';

const VALID_SECTIONS = new Set([
  'moderation',
  'users',
  'boards',
  'cards',
  'invites',
  'settings',
  'api-keys',
  'audit',
]);

export function AdminDashboardClient() {
  const { auth, authLoading } = useApp();
  const [section, setSection] = useState('moderation');

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('section');
    if (param && VALID_SECTIONS.has(param)) {
      setSection(param);
    }
  }, []);

  const handleSelect = (next: string) => {
    setSection(next);
    const url = new URL(window.location.href);
    url.searchParams.set('section', next);
    window.history.replaceState(null, '', url.toString());
  };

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
        <p className="text-sm text-muted">仅管理员可访问。</p>
        <div className="flex gap-2">
          <Link
            href="/"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            返回首页
          </Link>
          {!auth ? (
            <Link
              href="/login"
              className={buttonVariants({ variant: 'primary', size: 'sm' })}
            >
              去登录
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  const isOwner = auth.user.role === 'owner';
  const activeSection = section === 'api-keys' && !isOwner ? 'moderation' : section;

  const items: DrawerSectionItem[] = [
    { id: 'moderation', label: '待审队列', icon: <ShieldAlert className="size-4" /> },
    { id: 'users', label: '用户与徽章', icon: <Users className="size-4" /> },
    { id: 'boards', label: '论坛版块', icon: <LayoutGrid className="size-4" /> },
    { id: 'cards', label: '下载与资源', icon: <FolderKanban className="size-4" /> },
    { id: 'invites', label: '注册码', icon: <Ticket className="size-4" /> },
    { id: 'settings', label: '网站配置', icon: <Settings className="size-4" /> },
    {
      id: 'api-keys',
      label: 'API 密钥',
      icon: <KeyRound className="size-4" />,
      hidden: !isOwner,
    },
    { id: 'audit', label: '审计日志', icon: <FileText className="size-4" /> },
  ];

  const links = [
    { href: '/admin/mail', label: '邮件中心', icon: <Mail className="size-4" /> },
    { href: '/dashboard', label: '个人中心', icon: <Settings className="size-4" /> },
  ];

  return (
    <SectionDrawerLayout
      title="管理后台"
      activeId={activeSection}
      items={items}
      links={links}
      onSelect={handleSelect}
    >
      {activeSection === 'moderation' ? <ModerationPanel /> : null}
      {activeSection === 'users' ? <UsersBadgesPanel /> : null}
      {activeSection === 'boards' ? <BoardsPanel /> : null}
      {activeSection === 'cards' ? <CardsResourcesPanel /> : null}
      {activeSection === 'invites' ? <InvitesPanel /> : null}
      {activeSection === 'settings' ? (
        <div className="flex flex-col gap-6">
          <SettingsPanel />
          {isOwner ? <SiteIntegrationsPanel key={auth.user.id} /> : null}
        </div>
      ) : null}
      {activeSection === 'api-keys' && isOwner ? <ApiKeysPanel /> : null}
      {activeSection === 'audit' ? <AuditLogsPanel /> : null}
    </SectionDrawerLayout>
  );
}
