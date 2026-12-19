import { VerifyEmailForm } from '../../components/AuthForms';

export const dynamic = 'force-dynamic';

export default async function VerifyEmailPage(props: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await props.searchParams;
  return <VerifyEmailForm initialToken={token} />;
}
