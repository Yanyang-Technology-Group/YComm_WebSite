import { VerifyDeviceForm } from '../../components/AuthForms';

export const dynamic = 'force-dynamic';

export default async function VerifyDevicePage(props: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await props.searchParams;
  return <VerifyDeviceForm initialToken={token} />;
}
