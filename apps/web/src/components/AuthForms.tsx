'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Button,
  Checkbox,
  Description,
  Input,
  Label,
  Separator,
  TextField,
  buttonVariants,
  toast,
} from '@heroui/react';
import { Github, KeyRound } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../lib/api-client';
import { OAUTH_ERROR_MESSAGES, OAUTH_PROVIDER_LABELS, OAUTH_PROVIDERS } from '../lib/constants';
import { useApp } from './AppProviders';
import { CaptchaWidget } from './CaptchaWidget';

function TermsAgreement({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  const { siteConfig } = useApp();
  return (
    <Checkbox isSelected={checked} onChange={onChange}>
      <Checkbox.Content>
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
        <span className="text-xs leading-relaxed text-muted">
          我已阅读并同意{' '}
          {siteConfig.legalDocs.map((doc, idx) => (
            <span key={doc.href}>
              <Link
                href={doc.href}
                target="_blank"
                className="font-medium text-accent hover:underline"
              >
                {doc.label}
              </Link>
              {idx < siteConfig.legalDocs.length - 1 ? '、' : ''}
            </span>
          ))}
          （版本 {siteConfig.legalVersion}）
        </span>
      </Checkbox.Content>
    </Checkbox>
  );
}

export function LoginForm({ oauthError, addingAccount }: { oauthError?: string; addingAccount?: boolean }) {
  const router = useRouter();
  const { siteConfig, refreshAuth, refreshNav } = useApp();

  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [error, setError] = useState<string | null>(
    oauthError ? OAUTH_ERROR_MESSAGES[oauthError] ?? '第三方登录失败，请稍后重试。' : null,
  );
  const [submitting, setSubmitting] = useState(false);

  const loginProviders = OAUTH_PROVIDERS.filter((provider) => siteConfig.oauthProviders.includes(provider));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!login.trim() || !password) {
      setError('请填写用户名/邮箱和密码');
      return;
    }
    if (!agreeTerms) {
      setError('请阅读并勾选同意服务协议与隐私政策');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        needsVerification: boolean;
        needsBirthDate: boolean;
      }>('/api/auth/login', {
        method: 'POST',
        body: {
          login: login.trim(),
          password,
          rememberMe,
          agreeTerms: true,
          ...(captchaToken ? { captchaToken } : {}),
        },
      });
      if (addingAccount) {
        window.location.assign(res.needsBirthDate ? '/register/date' : res.needsVerification ? '/verify-email' : '/');
        return;
      }
      await Promise.all([refreshAuth(), refreshNav()]);
      toast.success('登录成功');
      if (res.needsBirthDate) router.push('/register/date');
      else if (res.needsVerification) router.push('/verify-email');
      else router.push('/');
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err));
      setCaptchaReset((n) => n + 1);
      setCaptchaToken('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-separator pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">{addingAccount ? '添加其他账号' : `登录 ${siteConfig.name}`}</h1>
        <p className="mt-1.5 text-sm text-muted">
          使用用户名或邮箱登录，继续参与讨论与管理资源。
        </p>
      </header>

      {error ? (
        <Alert status="danger" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{error}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
        <TextField fullWidth>
          <Label>用户名或邮箱</Label>
          <Input
            variant="secondary"
            autoComplete="username"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            placeholder="输入用户名或绑定邮箱"
          />
        </TextField>

        <TextField fullWidth>
          <Label>密码</Label>
          <Input
            type="password"
            variant="secondary"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="输入密码"
          />
        </TextField>

        <div className="flex items-center justify-between gap-2">
          <Checkbox isSelected={rememberMe} onChange={setRememberMe}>
            <Checkbox.Content>
              <Checkbox.Control>
                <Checkbox.Indicator />
              </Checkbox.Control>
              <span className="text-xs text-muted">15 天内免登录</span>
            </Checkbox.Content>
          </Checkbox>
          <Link href="/forgot-password" className="text-xs text-accent hover:underline">
            忘记密码？
          </Link>
        </div>

        <CaptchaWidget onTokenChange={setCaptchaToken} resetSignal={captchaReset} />

        <TermsAgreement checked={agreeTerms} onChange={setAgreeTerms} />

        <Button type="submit" variant="primary" fullWidth isDisabled={submitting}>
          {submitting ? '登录中…' : '登录'}
        </Button>
      </form>

      {loginProviders.length > 0 ? (
        <>
          <div className="flex items-center gap-3 text-xs text-muted">
            <Separator className="flex-1" />
            <span>或</span>
            <Separator className="flex-1" />
          </div>
          <div className="flex flex-col gap-2">
            {loginProviders.map((provider) => {
              const Icon = provider === 'github' ? Github : KeyRound;
              return (
                <a
                  key={provider}
                  href={`/api/auth/${provider}`}
                  className={buttonVariants({ variant: 'secondary', className: 'w-full' })}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  使用 {OAUTH_PROVIDER_LABELS[provider]} 登录
                </a>
              );
            })}
          </div>
        </>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-separator pt-4 text-xs text-muted">
        <span>
          还没有账号？{' '}
          <Link href="/register" className="font-medium text-accent hover:underline">
            立即注册
          </Link>
        </span>
        <Link href="/verify-email" className="hover:text-foreground hover:underline">
          没收到验证邮件？
        </Link>
      </div>
    </div>
  );
}

export function RegisterForm({ oauthError }: { oauthError?: string }) {
  const router = useRouter();
  const { siteConfig, refreshAuth, refreshNav } = useApp();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [error, setError] = useState<string | null>(
    oauthError ? OAUTH_ERROR_MESSAGES[oauthError] ?? '请先完成邮箱注册后再绑定第三方登录。' : null,
  );
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!agreeTerms) {
      setError('请阅读并勾选同意服务协议与隐私政策');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        needsVerification: boolean;
        needsBirthDate: boolean;
        alreadyRegistered: boolean;
      }>('/api/auth/register', {
        method: 'POST',
        body: {
          username: username.trim(),
          email: email.trim(),
          password,
          ...(inviteCode.trim() ? { inviteCode: inviteCode.trim() } : {}),
          agreeTerms: true,
          ...(captchaToken ? { captchaToken } : {}),
        },
      });
      await refreshAuth();
      await refreshNav();
      if (res.alreadyRegistered) {
        toast.info('如果该邮箱尚未注册，验证邮件已发出；若已注册请直接登录');
        router.push('/login');
      } else if (res.needsBirthDate) {
        toast.success('账号已创建，请先补填出生日期');
        router.push('/register/date');
      } else {
        toast.success('注册成功，请查收验证邮件');
        router.push('/verify-email');
      }
    } catch (err) {
      setError(getErrorMessage(err));
      setCaptchaReset((n) => n + 1);
      setCaptchaToken('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-separator pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">注册账号</h1>
        <p className="mt-1.5 text-sm text-muted">
          加入 {siteConfig.name}，创建后需完成出生日期登记与邮箱验证。
        </p>
      </header>

      {error ? (
        <Alert status="danger" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{error}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
        <TextField fullWidth>
          <Label>用户名</Label>
          <Input
            variant="secondary"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="3–20 位字母、数字、下划线或连字符"
          />
        </TextField>

        <TextField fullWidth>
          <Label>电子邮箱</Label>
          <Input
            type="email"
            variant="secondary"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
          />
        </TextField>

        <TextField fullWidth>
          <Label>密码</Label>
          <Input
            type="password"
            variant="secondary"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="至少 8 位，同时包含大小写字母"
          />
        </TextField>

        <TextField fullWidth>
          <Label>注册码（可选）</Label>
          <Input
            variant="secondary"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            placeholder="若持有邀请注册码可在此填写"
          />
          <Description>注册后也可在个人控制台中补绑。</Description>
        </TextField>

        <CaptchaWidget onTokenChange={setCaptchaToken} resetSignal={captchaReset} />

        <TermsAgreement checked={agreeTerms} onChange={setAgreeTerms} />

        <Button type="submit" variant="primary" fullWidth isDisabled={submitting}>
          {submitting ? '提交中…' : '创建账号'}
        </Button>
      </form>

      <p className="border-t border-separator pt-4 text-center text-xs text-muted">
        已有账号？{' '}
        <Link href="/login" className="font-medium text-accent hover:underline">
          直接登录
        </Link>
      </p>
    </div>
  );
}

function isUnder14Utc8(birthDate: string): boolean {
  const match = birthDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const birthYear = Number(match[1]);
  const birthMonth = Number(match[2]);
  const birthDay = Number(match[3]);
  const nowUtc8 = new Date(Date.now() + 8 * 3600_000);
  const year = nowUtc8.getUTCFullYear();
  const month = nowUtc8.getUTCMonth() + 1;
  const day = nowUtc8.getUTCDate();
  let age = year - birthYear;
  if (month < birthMonth || (month === birthMonth && day < birthDay)) {
    age -= 1;
  }
  return age < 14;
}

export function BirthDateForm() {
  const router = useRouter();
  const { auth, refreshAuth } = useApp();
  const [birthDate, setBirthDate] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const under14 = birthDate ? isUnder14Utc8(birthDate) : false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!birthDate) {
      setError('请选择出生日期');
      return;
    }
    if (under14 && !guardianEmail.trim()) {
      setError('未满 14 周岁须填写与本人邮箱不同的监护人邮箱');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ needsGuardianConsent: boolean }>('/api/auth/birth-date', {
        method: 'POST',
        body: {
          birthDate,
          ...(under14 ? { guardianEmail: guardianEmail.trim() } : {}),
        },
      });
      await refreshAuth();
      if (res.needsGuardianConsent) {
        toast.info('已向监护人邮箱发送确认链接，请提醒监护人查收');
      } else {
        toast.success('出生日期登记完成');
      }
      router.push(auth?.needsEmailVerification ? '/verify-email' : '/');
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-separator pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">补填出生日期</h1>
        <p className="mt-1.5 text-sm text-muted">
          依据《儿童个人信息保护规则》，请登记真实出生日期以完成账号合规校验。
        </p>
      </header>

      {error ? (
        <Alert status="danger" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{error}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
        <TextField fullWidth>
          <Label>出生日期</Label>
          <Input
            type="date"
            variant="secondary"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
          />
        </TextField>

        {under14 ? (
          <TextField fullWidth>
            <Label>监护人电子邮箱</Label>
            <Input
              type="email"
              variant="secondary"
              value={guardianEmail}
              onChange={(e) => setGuardianEmail(e.target.value)}
              placeholder="须与账号注册邮箱不同"
            />
            <Description>
              判定未满 14 周岁（按 UTC+8 计算），我们将发送监护人知情同意邮件。
            </Description>
          </TextField>
        ) : null}

        <Button type="submit" variant="primary" fullWidth isDisabled={submitting}>
          {submitting ? '保存中…' : '确认提交'}
        </Button>
      </form>
    </div>
  );
}

export function VerifyEmailForm({ initialToken }: { initialToken?: string }) {
  const router = useRouter();
  const { auth, refreshAuth } = useApp();
  const [token, setToken] = useState(initialToken ?? '');
  const [email, setEmail] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const autoRan = useRef(false);

  const verifyToken = async (rawToken: string) => {
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        body: { token: rawToken.trim() },
      });
      await refreshAuth();
      setStatusMessage('邮箱验证成功！现在可以正常使用全部社区功能。');
      toast.success('邮箱验证成功');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (initialToken && !autoRan.current) {
      autoRan.current = true;
      void verifyToken(initialToken);
    }
  }, [initialToken]);

  const handleResend = async () => {
    setError(null);
    setBusy(true);
    try {
      if (auth) {
        await apiFetch('/api/auth/resend-verification', { method: 'POST' });
        setStatusMessage(`已向 ${auth.email} 重新发送验证邮件，请查收。`);
      } else {
        if (!email.trim()) {
          setError('请输入注册时使用的电子邮箱');
          setBusy(false);
          return;
        }
        await apiFetch('/api/auth/resend-verification', {
          method: 'POST',
          body: { email: email.trim(), ...(captchaToken ? { captchaToken } : {}) },
        });
        setStatusMessage('如果该邮箱存在未验证账号，新的验证邮件已发送。');
        setCaptchaReset((n) => n + 1);
        setCaptchaToken('');
      }
      toast.success('请求已提交');
    } catch (err) {
      setError(getErrorMessage(err));
      setCaptchaReset((n) => n + 1);
      setCaptchaToken('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-separator pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">邮箱验证</h1>
        <p className="mt-1.5 text-sm text-muted">
          点击邮件中的验证链接会自动完成验证，或在此手动粘贴验证令牌 / 重发邮件。
        </p>
      </header>

      {statusMessage ? (
        <Alert status="success" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {statusMessage}
              <Button
                size="sm"
                variant="secondary"
                className="ml-3"
                onPress={() => router.push('/')}
              >
                返回首页
              </Button>
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      {error ? (
        <Alert status="danger" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{error}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (token.trim()) void verifyToken(token);
        }}
        className="flex flex-col gap-3"
      >
        <TextField fullWidth>
          <Label>验证令牌</Label>
          <Input
            variant="secondary"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="粘贴邮件中的验证令牌"
          />
        </TextField>
        <Button type="submit" variant="primary" isDisabled={busy || !token.trim()}>
          确认验证
        </Button>
      </form>

      <Separator />

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">没收到验证邮件？</h2>
        {!auth ? (
          <>
            <TextField fullWidth>
              <Label>注册邮箱</Label>
              <Input
                type="email"
                variant="secondary"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
              />
            </TextField>
            <CaptchaWidget onTokenChange={setCaptchaToken} resetSignal={captchaReset} />
          </>
        ) : (
          <p className="text-xs text-muted">当前账号邮箱：{auth.email}</p>
        )}
        <Button variant="secondary" isDisabled={busy} onPress={() => void handleResend()}>
          重新发送验证邮件
        </Button>
      </div>
    </div>
  );
}

export function VerifyDeviceForm({ initialToken }: { initialToken?: string }) {
  const router = useRouter();
  const { auth, refreshAuth } = useApp();
  const [token, setToken] = useState(initialToken ?? '');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const autoRan = useRef(false);

  const confirmDevice = async (rawToken: string) => {
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/verify-device', {
        method: 'POST',
        body: { token: rawToken.trim() },
      });
      await refreshAuth();
      setStatusMessage('当前设备已确认并加入受信任设备列表。');
      toast.success('设备确认成功');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (initialToken && !autoRan.current) {
      autoRan.current = true;
      void confirmDevice(initialToken);
    }
  }, [initialToken]);

  const handleResend = async () => {
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/resend-device', { method: 'POST' });
      setStatusMessage('已重新发送新设备确认邮件，请查收邮箱。');
      toast.success('确认邮件已发送');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-separator pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">新设备登录确认</h1>
        <p className="mt-1.5 text-sm text-muted">
          为了保护账号安全，首次在新设备登录时需通过邮件链接确认身份。
        </p>
      </header>

      {statusMessage ? (
        <Alert status="success" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {statusMessage}
              <Button size="sm" variant="secondary" className="ml-3" onPress={() => router.push('/')}>
                进入社区
              </Button>
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      {error ? (
        <Alert status="danger" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{error}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (token.trim()) void confirmDevice(token);
        }}
        className="flex flex-col gap-3"
      >
        <TextField fullWidth>
          <Label>确认令牌</Label>
          <Input
            variant="secondary"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="粘贴邮件中的确认令牌"
          />
        </TextField>
        <Button type="submit" variant="primary" isDisabled={busy || !token.trim()}>
          确认此设备
        </Button>
      </form>

      {auth?.pendingDevice ? (
        <Button variant="secondary" isDisabled={busy} onPress={() => void handleResend()}>
          重新发送确认邮件至 {auth.email}
        </Button>
      ) : null}
    </div>
  );
}

export function GuardianConsentForm({ initialToken }: { initialToken?: string }) {
  const [token, setToken] = useState(initialToken ?? '');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const autoRan = useRef(false);

  const confirm = async (rawToken: string) => {
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/guardian-consent', {
        method: 'POST',
        body: { token: rawToken.trim() },
      });
      setDone(true);
      toast.success('监护人同意已确认');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (initialToken && !autoRan.current) {
      autoRan.current = true;
      void confirm(initialToken);
    }
  }, [initialToken]);

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-separator pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">监护人同意确认</h1>
        <p className="mt-1.5 text-sm text-muted">
          确认未满 14 周岁用户的监护人知情与授权。
        </p>
      </header>
      {done ? (
        <Alert status="success" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>已记录监护人确认，感谢配合。</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      {error ? (
        <Alert status="danger" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{error}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      {!done ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (token.trim()) void confirm(token);
          }}
          className="flex flex-col gap-3"
        >
          <TextField fullWidth>
            <Label>确认令牌</Label>
            <Input
              variant="secondary"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </TextField>
          <Button type="submit" variant="primary" isDisabled={busy || !token.trim()}>
            确认同意
          </Button>
        </form>
      ) : null}
    </div>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError('请输入注册邮箱');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: email.trim(), ...(captchaToken ? { captchaToken } : {}) },
      });
      setDone(true);
      toast.success('重置请求已发送');
    } catch (err) {
      setError(getErrorMessage(err));
      setCaptchaReset((n) => n + 1);
      setCaptchaToken('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-separator pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">找回密码</h1>
        <p className="mt-1.5 text-sm text-muted">
          输入账号绑定的电子邮箱，我们将发送密码重置链接。
        </p>
      </header>

      {done ? (
        <Alert status="success" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              如果该邮箱对应有效账号，重置邮件已发送，请在 30 分钟内查收并完成重置。
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          {error ? (
            <Alert status="danger" className="rounded-xl shadow-none">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description>{error}</Alert.Description>
              </Alert.Content>
            </Alert>
          ) : null}
          <TextField fullWidth>
            <Label>电子邮箱</Label>
            <Input
              type="email"
              variant="secondary"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </TextField>
          <CaptchaWidget onTokenChange={setCaptchaToken} resetSignal={captchaReset} />
          <Button type="submit" variant="primary" fullWidth isDisabled={busy}>
            {busy ? '发送中…' : '发送重置邮件'}
          </Button>
        </form>
      )}

      <p className="border-t border-separator pt-4 text-center text-xs text-muted">
        <Link href="/login" className="text-accent hover:underline">
          返回登录
        </Link>
      </p>
    </div>
  );
}

export function ResetPasswordForm({ initialToken }: { initialToken?: string }) {
  const router = useRouter();
  const [token, setToken] = useState(initialToken ?? '');
  const [password, setPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!token.trim() || !password) {
      setError('请填写重置令牌和新密码');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: {
          token: token.trim(),
          password,
          ...(captchaToken ? { captchaToken } : {}),
        },
      });
      toast.success('密码已重置，请使用新密码登录');
      router.push('/login');
    } catch (err) {
      setError(getErrorMessage(err));
      setCaptchaReset((n) => n + 1);
      setCaptchaToken('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-separator pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">重置密码</h1>
        <p className="mt-1.5 text-sm text-muted">设置新密码后所有既有登录会话需重新登录。</p>
      </header>
      {error ? (
        <Alert status="danger" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{error}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
        <TextField fullWidth>
          <Label>重置令牌</Label>
          <Input variant="secondary" value={token} onChange={(e) => setToken(e.target.value)} />
        </TextField>
        <TextField fullWidth>
          <Label>新密码</Label>
          <Input
            type="password"
            variant="secondary"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="至少 8 位，包含大小写字母"
          />
        </TextField>
        <CaptchaWidget onTokenChange={setCaptchaToken} resetSignal={captchaReset} />
        <Button type="submit" variant="primary" fullWidth isDisabled={busy}>
          {busy ? '提交中…' : '确认重置'}
        </Button>
      </form>
    </div>
  );
}

export function ConfirmDeleteAccountForm({ initialToken }: { initialToken?: string }) {
  const { refreshAuth } = useApp();
  const [token, setToken] = useState(initialToken ?? '');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!token.trim()) {
      setError('请填写注销确认令牌');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/auth/delete-account/confirm', {
        method: 'POST',
        body: { token: token.trim() },
      });
      setDone(true);
      await refreshAuth();
      toast.success('账号已进入 3 天注销冷静期');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-separator pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">确认注销账号</h1>
        <p className="mt-1.5 text-sm text-muted">
          确认后账号将进入 3 天冷静期；期间重新登录可取消注销，到期未登录将永久注销。
        </p>
      </header>
      {done ? (
        <Alert status="warning" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              账号已进入 3 天注销冷静期。如需撤销，请在冷静期内重新登录。
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : (
        <form onSubmit={(e) => void handleConfirm(e)} className="flex flex-col gap-4">
          {error ? (
            <Alert status="danger" className="rounded-xl shadow-none">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description>{error}</Alert.Description>
              </Alert.Content>
            </Alert>
          ) : null}
          <TextField fullWidth>
            <Label>确认令牌</Label>
            <Input variant="secondary" value={token} onChange={(e) => setToken(e.target.value)} />
          </TextField>
          <Button type="submit" variant="danger" fullWidth isDisabled={busy}>
            {busy ? '处理中…' : '确认进入注销冷静期'}
          </Button>
        </form>
      )}
    </div>
  );
}
