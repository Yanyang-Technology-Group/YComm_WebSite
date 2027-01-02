import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { app } from '@ycomm/api';
import { CONTACT, getSiteBranding, LEGAL_DOCS, LEGAL_VERSION, SITE_NOTICE } from '@ycomm/config';
import { captchaConfig, enabledOAuthProviders } from '@ycomm/kernel';
import type { PublicSiteConfig } from './types';

export function getPublicSiteConfig(): PublicSiteConfig {
  const branding = getSiteBranding();
  const captcha = captchaConfig();
  return {
    name: branding.name,
    tagline: branding.tagline,
    description: branding.description,
    icp: branding.icp,
    sourceUrl: branding.sourceUrl,
    mirrorUrl: branding.mirrorUrl,
    giteaUrl: branding.giteaUrl,
    legalVersion: LEGAL_VERSION,
    legalDocs: LEGAL_DOCS.map((doc) => ({ href: doc.href, label: doc.label, mirror: doc.mirror })),
    contact: {
      email: CONTACT.email,
      qq: [...CONTACT.qq],
      responseWorkdays: CONTACT.responseWorkdays,
    },
    siteNotice: {
      text: SITE_NOTICE.text,
      href: SITE_NOTICE.href,
    },
    oauthProviders: [...enabledOAuthProviders()],
    captcha: captcha
      ? {
          endpoint: captcha.endpoint,
          widgetApi: captcha.widgetApi,
          script: captcha.script,
        }
      : null,
    appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev',
  };
}

// Deduplicate identical reads from the page and its layout without sharing data across users.
const requestApiGet = cache(async (path: string): Promise<unknown> => {
  try {
    const cookieStore = await cookies();
    const headerStore = await headers();
    const reqHeaders = new Headers();
    const cookieHeader = cookieStore.toString();
    if (cookieHeader) {
      reqHeaders.set('cookie', cookieHeader);
    }
    const ua = headerStore.get('user-agent');
    if (ua) {
      reqHeaders.set('user-agent', ua);
    }
    const xff = headerStore.get('x-forwarded-for');
    if (xff) {
      reqHeaders.set('x-forwarded-for', xff);
    }

    const response = await app.fetch(new Request(`http://internal${path}`, { headers: reqHeaders }));
    if (!response.ok) return null;
    const json = (await response.json()) as { ok: boolean; data?: unknown };
    if (!json.ok) return null;
    return json.data ?? null;
  } catch {
    return null;
  }
});

export async function serverApiGet<T>(path: string): Promise<T | null> {
  return (await requestApiGet(path)) as T | null;
}
