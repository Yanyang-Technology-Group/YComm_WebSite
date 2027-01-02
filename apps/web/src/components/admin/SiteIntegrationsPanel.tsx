'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, Description, Input, Label, Spinner, TextField } from '@heroui/react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import type { MailConfigView } from '../../lib/types';

const oauthLabels = { github: 'GitHub', google: 'Google', microsoft: 'Microsoft' } as const;
const oauthPath = '/api/admin/settings/oauth';
const mailPath = '/api/admin/mail/settings';

interface OAuthConfigView {
  provider: keyof typeof oauthLabels;
  clientId: string;
  redirectUri: string;
  configured: boolean;
  source: 'site' | 'environment' | 'none';
}

function IntegrationLoader<T>({ path, children }: { path: string; children: (data: T) => React.ReactNode }) {
  const [state, setState] = useState<{ data: T } | { error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void apiFetch<T>(path).then((data) => {
      if (active) setState({ data });
    }).catch((error: unknown) => {
      if (active) setState({ error: getErrorMessage(error) });
    });
    return () => { active = false; };
  }, [path, attempt]);

  if (!state) return <Spinner size="sm" aria-label="正在加载配置" />;
  if ('error' in state) return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm text-danger">{state.error}</p>
      <Button size="sm" variant="secondary" onPress={() => { setState(null); setAttempt((n) => n + 1); }}>重试</Button>
    </div>
  );
  return children(state.data);
}

function OAuthForm({ initial }: { initial: OAuthConfigView }) {
  const router = useRouter();
  const [config, setConfig] = useState(initial);
  const [clientId, setClientId] = useState(initial.clientId);
  const [clientSecret, setClientSecret] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const label = oauthLabels[config.provider];
  const needsSecret = !config.configured || clientId.trim() !== config.clientId;

  async function save() {
    setSaving(true);
    setFeedback(undefined);
    try {
      const res = await apiFetch<{ providers: OAuthConfigView[] }>(`${oauthPath}/${config.provider}`, {
        method: 'PUT', body: { clientId: clientId.trim(), clientSecret: clientSecret.trim() || undefined },
      });
      const next = res.providers.find((item) => item.provider === config.provider);
      if (next) { setConfig(next); setClientId(next.clientId); }
      setClientSecret('');
      setFeedback({ message: `${label} 登录配置已保存` });
      router.refresh();
    } catch (error) {
      setFeedback({ message: getErrorMessage(error), error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="flex min-w-0 flex-col gap-3 rounded-xl border border-separator bg-surface p-4"
      aria-label={`${label} 登录配置`} onSubmit={(e) => { e.preventDefault(); if (!saving) void save(); }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{label}</h3>
        <span className="rounded-full border border-separator px-2.5 py-1 text-xs text-muted">
          {config.source === 'site' ? '网站已配置' : config.source === 'environment' ? '使用环境变量' : '未配置'}
        </span>
      </div>
      <div>
        <p className="text-xs text-muted">回调地址</p>
        <code className="block break-all text-xs leading-relaxed">{config.redirectUri}</code>
      </div>
      <TextField fullWidth isRequired isDisabled={saving}>
        <Label>Client ID（客户端 ID）</Label>
        <Input variant="secondary" autoComplete="off" maxLength={512} value={clientId} onChange={(e) => setClientId(e.target.value)} />
      </TextField>
      <TextField fullWidth type="password" isRequired={needsSecret} isDisabled={saving}>
        <Label>Client Secret（客户端密钥）</Label>
        <Input variant="secondary" autoComplete="new-password" maxLength={4096} placeholder={config.configured ? '******' : '未配置'} value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} />
        <Description>{needsSecret ? '首次配置或更换 Client ID 时必填。Microsoft 请填写密钥的值，不是密钥 ID。' : '留空保留当前密钥。'}</Description>
      </TextField>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <Button size="sm" type="submit" isPending={saving} isDisabled={!clientId.trim() || (needsSecret && !clientSecret.trim())}>
          保存 {label}
        </Button>
        <SaveFeedback feedback={feedback} />
      </div>
    </form>
  );
}

function SaveFeedback({ feedback }: { feedback?: { message: string; error?: boolean } }) {
  return feedback ? (
    <p role={feedback.error ? 'alert' : 'status'} className={`text-sm ${feedback.error ? 'text-danger' : 'text-success'}`}>
      {feedback.message}
    </p>
  ) : null;
}

function ResendForm({ initial }: { initial: MailConfigView }) {
  const [config, setConfig] = useState(initial);
  const [fromAddress, setFromAddress] = useState(initial.fromAddress);
  const [secret, setSecret] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const hasResendKey = config.effectiveProvider === 'resend' && config.hasSecret;
  const needsKey = config.provider !== 'resend' || !hasResendKey;

  async function save() {
    setSaving(true);
    setFeedback(undefined);
    try {
      const res = await apiFetch<{ config: MailConfigView }>(mailPath, {
        method: 'PUT', body: { provider: 'resend', fromAddress: fromAddress.trim(), secret: secret.trim() || undefined },
      });
      setConfig(res.config);
      setFromAddress(res.config.fromAddress);
      setSecret('');
      setFeedback({ message: 'Resend 配置已保存，邮件中心也会使用这份配置。' });
    } catch (error) {
      setFeedback({ message: getErrorMessage(error), error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="flex max-w-lg flex-col gap-3" aria-label="Resend API 配置"
      onSubmit={(e) => { e.preventDefault(); if (!saving) void save(); }}>
      <p className="text-sm text-muted">
        当前发件模式：{config.provider === 'resend' ? 'Resend API' : config.provider === 'smtp' ? '自定义 SMTP' : '环境变量默认'}。
        {config.provider !== 'resend' && '在此保存会将网站发件模式切换为 Resend API。'}
      </p>
      <TextField fullWidth isRequired isDisabled={saving}>
        <Label>发件人地址（From）</Label>
        <Input variant="secondary" maxLength={320} value={fromAddress} onChange={(e) => setFromAddress(e.target.value)} placeholder="晏阳社区 <notice@example.com>" />
        <Description>请使用已在 Resend 验证的域名。</Description>
      </TextField>
      <TextField fullWidth type="password" isRequired={needsKey} isDisabled={saving}>
        <Label>Resend API Key</Label>
        <Input variant="secondary" autoComplete="new-password" maxLength={4096} placeholder={hasResendKey ? '******' : '未配置'} value={secret} onChange={(e) => setSecret(e.target.value)} />
        <Description>{needsKey ? '首次使用网站配置中的 Resend 发件时必填。' : '留空保留当前 API Key。'}</Description>
      </TextField>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button size="sm" type="submit" isPending={saving} isDisabled={!fromAddress.trim() || (needsKey && !secret.trim())}>
          {config.provider === 'resend' ? '保存 Resend' : '保存并启用 Resend'}
        </Button>
        <SaveFeedback feedback={feedback} />
      </div>
    </form>
  );
}

export function SiteIntegrationsPanel() {
  return (
    <div className="flex flex-col gap-6 border-t border-separator pt-6">
      <section aria-labelledby="site-oauth-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="site-oauth-heading" className="text-lg font-semibold">第三方登录</h2>
          <p className="text-sm text-muted">仅站长可管理。网站保存的配置优先于部署环境变量，密钥不会回显。</p>
        </div>
        <IntegrationLoader<{ providers: OAuthConfigView[] }> path={oauthPath}>
          {({ providers }) => (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {providers.map((provider) => <OAuthForm key={provider.provider} initial={provider} />)}
            </div>
          )}
        </IntegrationLoader>
      </section>
      <section aria-labelledby="site-resend-heading" className="flex flex-col gap-3 border-t border-separator pt-5">
        <div>
          <h2 id="site-resend-heading" className="text-lg font-semibold">Resend 邮件服务</h2>
          <p className="text-sm text-muted">与 <Link href="/admin/mail" className="text-accent underline underline-offset-2">邮件中心</Link> 的发件配置同步。SMTP 和环境变量模式仍可在邮件中心管理。</p>
        </div>
        <IntegrationLoader<{ config: MailConfigView }> path={mailPath}>
          {({ config }) => <ResendForm initial={config} />}
        </IntegrationLoader>
      </section>
    </div>
  );
}
