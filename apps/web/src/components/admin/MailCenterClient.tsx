'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Button,
  Chip,
  Input,
  Label,
  ListBox,
  Select,
  Separator,
  Spinner,
  Table,
  Tabs,
  TextArea,
  TextField,
  toast,
} from '@heroui/react';
import { Check, Eye, Mail, Send, Trash2, X } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import { formatDateTime, isStaff } from '../../lib/format';
import type {
  MailBackgroundType,
  MailCampaignItem,
  MailConfigView,
  MailProviderType,
  MailTemplateItem,
  SmtpSecurityType,
} from '../../lib/types';
import { useApp } from '../AppProviders';

export function MailCenterClient() {
  const { auth, authLoading } = useApp();
  const isOwner = auth?.user.role === 'owner';
  const [tab, setTab] = useState('compose');

  const [templates, setTemplates] = useState<MailTemplateItem[]>([]);
  const [campaigns, setCampaigns] = useState<MailCampaignItem[]>([]);
  const [mailConfig, setMailConfig] = useState<MailConfigView | null>(null);

  // Compose
  const [subject, setSubject] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [background, setBackground] = useState<MailBackgroundType>('community');
  const [bodyHtml, setBodyHtml] = useState('<p>你好，这里是晏阳社区官方通知。</p>');
  const [recipientsText, setRecipientsText] = useState('');
  const [previewHtml, setPreviewHtml] = useState('');
  const [busy, setBusy] = useState(false);

  // Template editor (owner)
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');

  // Campaign review note
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  // Provider config (owner)
  const [provider, setProvider] = useState<MailProviderType>('environment');
  const [fromAddress, setFromAddress] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecurity, setSmtpSecurity] = useState<SmtpSecurityType>('starttls');
  const [smtpUser, setSmtpUser] = useState('');
  const [secret, setSecret] = useState('');

  const loadTemplates = async () => {
    try {
      const res = await apiFetch<{ templates: MailTemplateItem[] }>('/api/admin/mail/templates');
      setTemplates(res.templates ?? []);
    } catch {
      // ignore
    }
  };

  const loadCampaigns = async () => {
    try {
      const res = await apiFetch<{ campaigns: MailCampaignItem[] }>('/api/admin/mail/campaigns');
      setCampaigns(res.campaigns ?? []);
    } catch {
      // ignore
    }
  };

  const loadSettings = async () => {
    if (!isOwner) return;
    try {
      const res = await apiFetch<{ config: MailConfigView }>('/api/admin/mail/settings');
      const cfg = res.config;
      setMailConfig(cfg);
      setProvider(cfg.provider);
      setFromAddress(cfg.fromAddress);
      setSmtpHost(cfg.smtpHost);
      setSmtpPort(String(cfg.smtpPort || 587));
      setSmtpSecurity(cfg.smtpSecurity);
      setSmtpUser(cfg.smtpUser);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  useEffect(() => {
    if (!authLoading && auth && isStaff(auth.user.role)) {
      void loadTemplates();
      void loadCampaigns();
      if (isOwner) void loadSettings();
    }
  }, [authLoading, auth, isOwner]);

  if (authLoading) {
    return <div className="flex justify-center py-20"><Spinner /></div>;
  }

  if (!auth || !isStaff(auth.user.role)) {
    return (
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="text-xl font-semibold">需要管理员权限</h1>
        <p className="text-sm text-muted">只有管理员或站长可以访问邮件中心。</p>
        <Link href="/">
          <Button variant="secondary" size="sm">返回首页</Button>
        </Link>
      </div>
    );
  }

  const handlePreview = async () => {
    if (!subject.trim() || !bodyHtml.trim()) {
      toast.warning('请先填写邮件主题与正文 HTML');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ html: string }>('/api/admin/mail/preview', {
        method: 'POST',
        body: { subject: subject.trim(), subtitle: subtitle.trim(), background, bodyHtml },
      });
      setPreviewHtml(res.html);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCampaign = async () => {
    const recipients = recipientsText
      .split(/[\n,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!subject.trim() || !bodyHtml.trim() || recipients.length === 0) {
      toast.warning('请填写主题、正文及至少一个收件邮箱');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/admin/mail/campaigns', {
        method: 'POST',
        body: {
          subject: subject.trim(),
          subtitle: subtitle.trim(),
          background,
          bodyHtml,
          recipients,
        },
      });
      toast.success('群发申请已提交，等待站长审批');
      setRecipientsText('');
      await loadCampaigns();
      setTab('campaigns');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDecideCampaign = async (id: string, decision: 'approve' | 'reject') => {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/mail/campaigns/${id}/decide`, {
        method: 'POST',
        body: { decision, note: reviewNotes[id]?.trim() || undefined },
      });
      toast.success(decision === 'approve' ? '已批准并进入发送队列' : '已驳回该邮件任务');
      await loadCampaigns();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!tplName.trim() || !subject.trim() || !bodyHtml.trim()) {
      toast.warning('请填写模板名称、主题和正文 HTML');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: tplName.trim(),
        subject: subject.trim(),
        subtitle: subtitle.trim(),
        background,
        bodyHtml,
      };
      if (editingTplId) {
        await apiFetch(`/api/admin/mail/templates/${editingTplId}`, {
          method: 'PUT',
          body: payload,
        });
        toast.success('模板已更新');
      } else {
        await apiFetch('/api/admin/mail/templates', { method: 'POST', body: payload });
        toast.success('模板已保存');
      }
      setEditingTplId(null);
      setTplName('');
      await loadTemplates();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await apiFetch(`/api/admin/mail/templates/${id}`, { method: 'DELETE' });
      toast.success('模板已删除');
      await loadTemplates();
    } catch (err) {
      toast.danger(getErrorMessage(err));
    }
  };

  const handleSaveConfig = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ config: MailConfigView }>('/api/admin/mail/settings', {
        method: 'PUT',
        body: {
          provider,
          fromAddress: fromAddress.trim(),
          smtpHost: smtpHost.trim(),
          smtpPort: Number.parseInt(smtpPort, 10) || 587,
          smtpSecurity,
          smtpUser: smtpUser.trim(),
          ...(secret ? { secret } : {}),
        },
      });
      setMailConfig(res.config);
      setSecret('');
      toast.success('发件服务配置已加密保存');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 border-b border-separator pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Mail className="size-5 text-accent" />
            <h1 className="text-2xl font-semibold tracking-tight">邮件中心</h1>
          </div>
          <p className="mt-1.5 text-sm text-muted">
            撰写官方通知邮件、沙箱安全预览、管理模板与站长审批发送队列。
          </p>
        </div>
        <Link href="/admin">
          <Button size="sm" variant="secondary">返回管理后台</Button>
        </Link>
      </header>

      <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
        <Tabs.ListContainer>
          <Tabs.List aria-label="邮件中心分页">
            <Tabs.Tab id="compose">撰写与群发<Tabs.Indicator /></Tabs.Tab>
            <Tabs.Tab id="campaigns">发送记录与审批<Tabs.Indicator /></Tabs.Tab>
            <Tabs.Tab id="templates">预制模板<Tabs.Indicator /></Tabs.Tab>
            {isOwner ? (
              <Tabs.Tab id="settings">发件服务配置<Tabs.Indicator /></Tabs.Tab>
            ) : null}
          </Tabs.List>
        </Tabs.ListContainer>

        {/* 撰写与群发 */}
        <Tabs.Panel id="compose" className="grid grid-cols-1 gap-8 pt-5 xl:grid-cols-2">
          <div className="flex flex-col gap-4">
            {templates.length > 0 ? (
              <Select
                fullWidth
                placeholder="可选：从预制模板填充"
                onSelectionChange={(key) => {
                  const found = templates.find((t) => t.id === String(key));
                  if (found) {
                    setSubject(found.subject);
                    setSubtitle(found.subtitle);
                    setBackground(found.background);
                    setBodyHtml(found.bodyHtml);
                    toast.info(`已套用模板「${found.name}」`);
                  }
                }}
              >
                <Label>套用模板</Label>
                <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    {templates.map((t) => (
                      <ListBox.Item key={t.id} id={t.id} textValue={t.name}>
                        {t.name}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    ))}
                  </ListBox>
                </Select.Popover>
              </Select>
            ) : null}

            <TextField fullWidth>
              <Label>邮件主题</Label>
              <Input variant="secondary" value={subject} onChange={(e) => setSubject(e.target.value)} />
            </TextField>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <TextField fullWidth className="sm:col-span-2">
                <Label>副标题</Label>
                <Input variant="secondary" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
              </TextField>
              <Select
                fullWidth
                selectedKey={background}
                onSelectionChange={(k) => setBackground(String(k) as MailBackgroundType)}
              >
                <Label>背景风格</Label>
                <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    <ListBox.Item id="community" textValue="community">community<ListBox.ItemIndicator /></ListBox.Item>
                    <ListBox.Item id="city" textValue="city">city<ListBox.ItemIndicator /></ListBox.Item>
                  </ListBox>
                </Select.Popover>
              </Select>
            </div>

            <TextField fullWidth>
              <Label>正文 HTML（后端自动清洗危险标签）</Label>
              <TextArea
                variant="secondary"
                rows={8}
                value={bodyHtml}
                onChange={(e) => setBodyHtml(e.target.value)}
                className="font-mono text-xs"
              />
            </TextField>

            <TextField fullWidth>
              <Label>收件邮箱（逗号、空格或换行分隔）</Label>
              <TextArea
                variant="secondary"
                rows={3}
                value={recipientsText}
                onChange={(e) => setRecipientsText(e.target.value)}
                placeholder="alice@example.com&#10;bob@example.com"
              />
            </TextField>

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" isDisabled={busy} onPress={() => void handlePreview()}>
                <Eye className="size-4" />
                安全预览
              </Button>
              <Button variant="primary" isDisabled={busy} onPress={() => void handleSubmitCampaign()}>
                <Send className="size-4" />
                提交审批队列
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-muted">沙箱预览（iframe sandbox=""）</p>
            {previewHtml ? (
              <iframe
                title="邮件预览"
                sandbox=""
                srcDoc={previewHtml}
                className="h-[520px] w-full rounded-xl border border-separator bg-white"
              />
            ) : (
              <div className="flex h-[520px] items-center justify-center rounded-xl border border-separator bg-surface-secondary/40 text-sm text-muted">
                点击左侧“安全预览”查看渲染效果
              </div>
            )}
          </div>
        </Tabs.Panel>

        {/* 发送记录与审批 */}
        <Tabs.Panel id="campaigns" className="pt-5">
          {campaigns.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted">暂无邮件发送记录</p>
          ) : (
            <div className="divide-y divide-separator border-y border-separator">
              {campaigns.map((c) => (
                <div key={c.id} className="flex flex-col gap-3 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{c.subject}</span>
                      <Chip
                        size="sm"
                        variant="soft"
                        color={
                          c.status === 'sent'
                            ? 'success'
                            : c.status === 'rejected' || c.status === 'failed'
                              ? 'danger'
                              : c.status === 'pending'
                                ? 'warning'
                                : 'accent'
                        }
                      >
                        {c.status}
                      </Chip>
                    </div>
                    <span className="text-xs text-muted">
                      {c.creatorUsername || '—'} · {formatDateTime(c.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-muted tabular-nums">
                    投递进度：已发送 {c.delivery.sent} / 队列中 {c.delivery.queued} / 失败 {c.delivery.failed} / 总计 {c.delivery.total}
                  </p>
                  {isOwner && c.status === 'pending' ? (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <TextField aria-label="审批备注" className="flex-1">
                        <Input
                          variant="secondary"
                          value={reviewNotes[c.id] ?? ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                          }
                          placeholder="可选：审批备注"
                        />
                      </TextField>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="primary"
                          isDisabled={busy}
                          onPress={() => void handleDecideCampaign(c.id, 'approve')}
                        >
                          <Check className="size-3.5" />
                          批准发送
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          isDisabled={busy}
                          onPress={() => void handleDecideCampaign(c.id, 'reject')}
                        >
                          <X className="size-3.5" />
                          驳回
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Tabs.Panel>

        {/* 预制模板 */}
        <Tabs.Panel id="templates" className="flex flex-col gap-6 pt-5">
          {isOwner ? (
            <div className="flex flex-col gap-3 border-b border-separator pb-5">
              <p className="text-xs text-muted">
                可将当前“撰写与群发”标签页中的主题、副标题、背景与正文保存为新模板或覆盖现有模板。
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <TextField className="w-64">
                  <Label>模板名称</Label>
                  <Input
                    variant="secondary"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="如：版本更新通知"
                  />
                </TextField>
                <Button size="sm" variant="primary" isDisabled={busy} onPress={() => void handleSaveTemplate()}>
                  {editingTplId ? '更新选中模板' : '保存为新模板'}
                </Button>
                {editingTplId ? (
                  <Button size="sm" variant="ghost" onPress={() => { setEditingTplId(null); setTplName(''); }}>
                    取消编辑
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          <Table variant="secondary">
            <Table.ScrollContainer>
              <Table.Content aria-label="邮件模板">
                <Table.Header>
                  <Table.Column isRowHeader>名称</Table.Column>
                  <Table.Column>主题</Table.Column>
                  <Table.Column>背景</Table.Column>
                  <Table.Column className="text-right">操作</Table.Column>
                </Table.Header>
                <Table.Body>
                  {templates.map((t) => (
                    <Table.Row key={t.id}>
                      <Table.Cell className="text-sm font-medium">{t.name}</Table.Cell>
                      <Table.Cell className="text-sm text-muted">{t.subject}</Table.Cell>
                      <Table.Cell><Chip size="sm" variant="tertiary">{t.background}</Chip></Table.Cell>
                      <Table.Cell className="text-right">
                        <div className="inline-flex gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onPress={() => {
                              setSubject(t.subject);
                              setSubtitle(t.subtitle);
                              setBackground(t.background);
                              setBodyHtml(t.bodyHtml);
                              setTab('compose');
                            }}
                          >
                            载入撰写
                          </Button>
                          {isOwner ? (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                onPress={() => {
                                  setEditingTplId(t.id);
                                  setTplName(t.name);
                                  setSubject(t.subject);
                                  setSubtitle(t.subtitle);
                                  setBackground(t.background);
                                  setBodyHtml(t.bodyHtml);
                                }}
                              >
                                编辑
                              </Button>
                              <Button
                                isIconOnly
                                size="sm"
                                variant="ghost"
                                className="text-danger"
                                aria-label="删除模板"
                                onPress={() => void handleDeleteTemplate(t.id)}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        </Tabs.Panel>

        {/* 发件服务配置（仅站长） */}
        {isOwner ? (
          <Tabs.Panel id="settings" className="max-w-xl flex flex-col gap-4 pt-5">
            {mailConfig ? (
              <Alert status={mailConfig.configured ? 'success' : 'warning'} className="rounded-xl shadow-none">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description>
                    当前服务：{mailConfig.provider} · {mailConfig.configured ? '已配置可用' : '未配置（退化为控制台日志输出）'}
                  </Alert.Description>
                </Alert.Content>
              </Alert>
            ) : null}

            <Select
              fullWidth
              selectedKey={provider}
              onSelectionChange={(k) => setProvider(String(k) as MailProviderType)}
            >
              <Label>发件服务模式</Label>
              <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
              <Select.Popover>
                <ListBox>
                  <ListBox.Item id="environment" textValue="环境变量默认">环境变量默认<ListBox.ItemIndicator /></ListBox.Item>
                  <ListBox.Item id="smtp" textValue="自定义 SMTP">自定义 SMTP<ListBox.ItemIndicator /></ListBox.Item>
                  <ListBox.Item id="resend" textValue="Resend API">Resend API<ListBox.ItemIndicator /></ListBox.Item>
                </ListBox>
              </Select.Popover>
            </Select>

            <TextField fullWidth>
              <Label>发件人地址（From）</Label>
              <Input
                variant="secondary"
                value={fromAddress}
                onChange={(e) => setFromAddress(e.target.value)}
                placeholder="晏阳社区 <noreply@example.com>"
              />
            </TextField>

            {provider === 'smtp' ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <TextField fullWidth className="sm:col-span-2">
                    <Label>SMTP 主机</Label>
                    <Input variant="secondary" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} />
                  </TextField>
                  <TextField fullWidth>
                    <Label>端口</Label>
                    <Input type="number" variant="secondary" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} />
                  </TextField>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select
                    fullWidth
                    selectedKey={smtpSecurity}
                    onSelectionChange={(k) => setSmtpSecurity(String(k) as SmtpSecurityType)}
                  >
                    <Label>传输安全</Label>
                    <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        <ListBox.Item id="starttls" textValue="STARTTLS">STARTTLS<ListBox.ItemIndicator /></ListBox.Item>
                        <ListBox.Item id="tls" textValue="TLS/SSL">TLS/SSL<ListBox.ItemIndicator /></ListBox.Item>
                        <ListBox.Item id="plain" textValue="Plain">Plain<ListBox.ItemIndicator /></ListBox.Item>
                      </ListBox>
                    </Select.Popover>
                  </Select>
                  <TextField fullWidth>
                    <Label>SMTP 用户名</Label>
                    <Input variant="secondary" value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} />
                  </TextField>
                </div>
              </>
            ) : null}

            {provider !== 'environment' ? (
              <TextField fullWidth>
                <Label>{provider === 'resend' ? 'Resend API Key' : 'SMTP 密码'}</Label>
                <Input
                  type="password"
                  variant="secondary"
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder={mailConfig?.hasSecret ? '留空则保留现有已加密凭据' : '输入新凭据'}
                />
              </TextField>
            ) : null}

            <Separator />
            <div>
              <Button variant="primary" isDisabled={busy} onPress={() => void handleSaveConfig()}>
                {busy ? '保存中…' : '保存发件配置'}
              </Button>
            </div>
          </Tabs.Panel>
        ) : null}
      </Tabs>
    </div>
  );
}
