import Link from 'next/link';
import { buttonVariants } from '@heroui/react';
import { serverApiGet } from '../../../lib/server-api';
import type { UserProfileView } from '../../../lib/types';
import { UserProfileClient } from '../../../components/UserProfileClient';

export const dynamic = 'force-dynamic';

export default async function UserProfilePage(props: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await props.params;
  const res = await serverApiGet<{ profile: UserProfileView }>(
    `/api/users/${encodeURIComponent(username)}`,
  );

  if (!res?.profile) {
    return (
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="text-xl font-semibold">用户不存在</h1>
        <p className="text-sm text-muted">该用户可能已注销、被封禁或用户名有误。</p>
        <Link href="/" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
          返回首页
        </Link>
      </div>
    );
  }

  return <UserProfileClient initialProfile={res.profile} />;
}
