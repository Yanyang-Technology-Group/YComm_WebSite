import { getMicrosoftCopyrightYear } from '../lib/microsoft-time';

export function CopyrightLine({ year }: { year?: string | null }) {
  return <span>{year ? `© 2025-${year} 晏阳技术组 版权所有` : '© 晏阳技术组 版权所有'}</span>;
}

export async function FooterCopyright() {
  return <CopyrightLine year={await getMicrosoftCopyrightYear()} />;
}
