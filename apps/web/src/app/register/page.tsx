import { RegisterForm } from '../../components/AuthForms';

export const dynamic = 'force-dynamic';

export default async function RegisterPage(props: {
  searchParams: Promise<{ oauth?: string }>;
}) {
  const { oauth } = await props.searchParams;
  return <RegisterForm oauthError={oauth} />;
}
