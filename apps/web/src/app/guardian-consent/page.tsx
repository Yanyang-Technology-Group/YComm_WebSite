import { GuardianConsentForm } from '../../components/AuthForms';

export const dynamic = 'force-dynamic';

export default async function GuardianConsentPage(props: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await props.searchParams;
  return <GuardianConsentForm initialToken={token} />;
}
