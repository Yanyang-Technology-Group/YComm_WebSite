import { LoginForm } from '../../components/AuthForms';

export const dynamic = 'force-dynamic';

export default async function LoginPage(props: {
  searchParams: Promise<{ oauth?: string }>;
}) {
  const { oauth } = await props.searchParams;
  return <LoginForm oauthError={oauth} />;
}
