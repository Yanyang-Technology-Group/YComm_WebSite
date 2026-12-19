import { DashboardClient } from '../../components/DashboardClient';

export const dynamic = 'force-dynamic';

export default async function DashboardPage(props: {
  searchParams: Promise<{ bind?: string }>;
}) {
  const { bind } = await props.searchParams;
  return <DashboardClient bindResult={bind} />;
}
