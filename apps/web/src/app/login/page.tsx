import { LoginForm } from '../../components/AuthForms';

export const dynamic = 'force-dynamic';

export default async function LoginPage(props: {
  searchParams: Promise<{ oauth?: string; add?: string }>;
}) {
  const { oauth, add } = await props.searchParams;
  return <LoginForm oauthError={oauth} addingAccount={add === '1'} />;
}
