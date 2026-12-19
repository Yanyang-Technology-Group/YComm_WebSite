import { ConfirmDeleteAccountForm } from '../../components/AuthForms';

export const dynamic = 'force-dynamic';

export default async function DeleteAccountPage(props: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await props.searchParams;
  return <ConfirmDeleteAccountForm initialToken={token} />;
}
