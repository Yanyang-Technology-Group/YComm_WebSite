import { ResetPasswordForm } from '../../components/AuthForms';

export const dynamic = 'force-dynamic';

export default async function ResetPasswordPage(props: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await props.searchParams;
  return <ResetPasswordForm initialToken={token} />;
}
