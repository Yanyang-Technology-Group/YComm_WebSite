'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Breadcrumbs,
  Button,
  Chip,
  Disclosure,
  Input,
  Label,
  ListBox,
  Modal,
  Pagination,
  Select,
  Separator,
  TextArea,
  TextField,
  buttonVariants,
  toast,
} from '@heroui/react';
import {
  ArrowRight,
  Copy,
  Download,
  ExternalLink,
  Flag,
  Folder,
  KeyRound,
  Link2,
  Plus,
  Upload,
} from 'lucide-react';
import { apiFetch, apiUpload, getErrorMessage } from '../lib/api-client';
import { DEFAULT_PAGE_SIZE, VISIBILITY_LABELS } from '../lib/constants';
import { formatDateTime, isStaff } from '../lib/format';
import type {
  DownloadCardItem,
  DownloadCategoryItem,
  DownloadResourceDetail,
  DownloadResourceListItem,
} from '../lib/types';
import { useApp } from './AppProviders';
import { MarkdownContent } from './MarkdownContent';

interface DownloadsClientProps {
  cards: DownloadCardItem[];
  categories: DownloadCategoryItem[];
  initialResources: DownloadResourceListItem[];
  initialTotal: number;
  activeCardId?: string | null;
  initialCategorySlug?: string | null;
}

export function DownloadsClient({
  cards,
  categories,
  initialResources,
  initialTotal,
  activeCardId = null,
  initialCategorySlug = null,
}: DownloadsClientProps) {
  const router = useRouter();
  const { auth } = useApp();
  const staff = isStaff(auth?.user.role);

  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>(
    initialCategorySlug ?? '',
  );
  const [resources, setResources] = useState<DownloadResourceListItem[]>(initialResources);
  const [total, setTotal] = useState(initialTotal);
  const [offset, setOffset] = useState(0);
  const [loadingList, setLoadingList] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeResource, setActiveResource] = useState<DownloadResourceDetail | null>(null);
  const [extractCode, setExtractCode] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [oneTimeResult, setOneTimeResult] = useState<{
    title: string;
    url: string;
    expiresAt: string;
  } | null>(null);

  // Staff publish resource modal
  const [publishOpen, setPublishOpen] = useState(false);
  const [pubCategory, setPubCategory] = useState(categories[0]?.slug ?? '');
  const [pubTitle, setPubTitle] = useState('');
  const [pubSummary, setPubSummary] = useState('');
  const [pubVersion, setPubVersion] = useState('');
  const [pubDescription, setPubDescription] = useState('');
  const [pubSourceType, setPubSourceType] = useState<'external' | 'local'>('external');
  const [pubVisibility, setPubVisibility] = useState<'public' | 'login' | 'invite'>('login');
  const [pubLinkUrl, setPubLinkUrl] = useState('');
  const [pubExtractCode, setPubExtractCode] = useState('');
  const [pubSubmitting, setPubSubmitting] = useState(false);
  const uploadFileRef = useRef<HTMLInputElement | null>(null);
  const [pubFile, setPubFile] = useState<File | null>(null);

  const cardById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const currentCard = activeCardId ? cardById.get(activeCardId) ?? null : null;
  const showResourceLibrary = !activeCardId || currentCard?.kind === 'resources';

  const breadcrumbsChain = useMemo(() => {
    const chain: DownloadCardItem[] = [];
    let cursor = currentCard;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      chain.unshift(cursor);
      cursor = cursor.parentId ? cardById.get(cursor.parentId) ?? null : null;
    }
    return chain;
  }, [currentCard, cardById]);

  const childCards = useMemo(() => {
    const parentMatch = activeCardId ?? null;
    return cards
      .filter((c) => (c.parentId ?? null) === parentMatch)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.position - b.position);
  }, [cards, activeCardId]);

  const loadResources = async (categorySlug: string, nextOffset: number) => {
    setLoadingList(true);
    try {
      const cat = categories.find((c) => c.slug === categorySlug);
      const query = new URLSearchParams({
        offset: String(nextOffset),
        limit: String(DEFAULT_PAGE_SIZE),
      });
      if (cat) query.set('categoryId', cat.id);
      const res = await apiFetch<{ resources: DownloadResourceListItem[]; total: number }>(
        `/api/downloads/resources?${query.toString()}`,
      );
      setResources(res.resources ?? []);
      setTotal(res.total ?? 0);
      setOffset(nextOffset);
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setLoadingList(false);
    }
  };

  const handleGenerateOneTime = async (card: DownloadCardItem) => {
    try {
      const res = await apiFetch<{ url: string; expiresAt: string }>(
        `/api/downloads/cards/${card.id}/one-time-links`,
        { method: 'POST' },
      );
      const absolute =
        typeof window !== 'undefined' ? `${window.location.origin}${res.url}` : res.url;
      setOneTimeResult({ title: card.title, url: absolute, expiresAt: res.expiresAt });
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(absolute).catch(() => {});
      }
      toast.success('已生成一次性下载链接并尝试复制到剪贴板');
    } catch (error) {
      toast.danger(getErrorMessage(error));
    }
  };

  const handleOpenDetail = async (resourceId: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setExtractCode(null);
    setReportReason('');
    try {
      const res = await apiFetch<{ resource: DownloadResourceDetail }>(
        `/api/downloads/resources/${resourceId}`,
      );
      setActiveResource(res.resource);
    } catch (error) {
      setDetailOpen(false);
      toast.danger(getErrorMessage(error));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleFetchExtractCode = async () => {
    if (!activeResource) return;
    try {
      const res = await apiFetch<{ extractCode: string | null }>(
        `/api/downloads/resources/${activeResource.id}/extract-code`,
      );
      setExtractCode(res.extractCode ?? '该资源未设置提取码');
    } catch (error) {
      toast.danger(getErrorMessage(error));
    }
  };

  const handleReport = async () => {
    if (!activeResource) return;
    setReporting(true);
    try {
      await apiFetch(`/api/downloads/resources/${activeResource.id}/report`, {
        method: 'POST',
        body: { reason: reportReason.trim() || undefined },
      });
      setReportReason('');
      toast.success('失效反馈已提交，感谢告知');
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setReporting(false);
    }
  };

  const handlePublish = async () => {
    if (!pubCategory || !pubTitle.trim()) {
      toast.warning('请填写分类与资源标题');
      return;
    }
    setPubSubmitting(true);
    try {
      const created = await apiFetch<{ resource: DownloadResourceDetail }>(
        '/api/downloads/resources',
        {
          method: 'POST',
          body: {
            categorySlug: pubCategory,
            title: pubTitle.trim(),
            summary: pubSummary.trim(),
            versionLabel: pubVersion.trim() || undefined,
            description: pubDescription.trim(),
            sourceType: pubSourceType,
            visibility: pubVisibility,
          },
        },
      );

      if (pubSourceType === 'external' && pubLinkUrl.trim()) {
        await apiFetch(`/api/downloads/resources/${created.resource.id}/links`, {
          method: 'POST',
          body: {
            kind: 'primary',
            sourceType: 'external',
            url: pubLinkUrl.trim(),
            extractCode: pubExtractCode.trim() || undefined,
          },
        });
      } else if (pubSourceType === 'local' && pubFile) {
        await apiUpload(`/api/downloads/resources/${created.resource.id}/upload`, pubFile, 'file');
      }

      toast.success(
        auth?.user.role === 'owner'
          ? '资源已发布'
          : '资源已提交，等待站长审核通过后上架',
      );
      setPublishOpen(false);
      setPubTitle('');
      setPubSummary('');
      setPubVersion('');
      setPubDescription('');
      setPubLinkUrl('');
      setPubExtractCode('');
      setPubFile(null);
      await loadResources(selectedCategorySlug, 0);
    } catch (error) {
      toast.danger(getErrorMessage(error));
    } finally {
      setPubSubmitting(false);
    }
  };

  const page = Math.floor(offset / DEFAULT_PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / DEFAULT_PAGE_SIZE));

  return (
    <div className="flex flex-col gap-8">
      {/* 面包屑（层级目录） */}
      {activeCardId ? (
        <Breadcrumbs>
          <Breadcrumbs.Item onPress={() => router.push('/downloads')}>下载区</Breadcrumbs.Item>
          {breadcrumbsChain.map((item, idx) => (
            <Breadcrumbs.Item
              key={item.id}
              onPress={
                idx < breadcrumbsChain.length - 1
                  ? () => router.push(`/downloads/card/${item.id}`)
                  : undefined
              }
            >
              {item.title}
            </Breadcrumbs.Item>
          ))}
        </Breadcrumbs>
      ) : null}

      <header className="flex flex-col gap-4 border-b border-separator pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {currentCard ? currentCard.title : '下载区'}
          </h1>
          {currentCard?.subtitle ? (
            <p className="mt-1.5 text-sm text-muted">{currentCard.subtitle}</p>
          ) : null}
        </div>

        {staff && showResourceLibrary ? (
          <Button variant="primary" onPress={() => setPublishOpen(true)}>
            <Plus className="size-4" />
            发布资源
          </Button>
        ) : null}
      </header>

      {/* 当前若为 redirect 叶子卡片 */}
      {currentCard && currentCard.kind === 'redirect' ? (
        <section className="flex flex-col gap-4 border-b border-separator pb-7">
          <div className="flex flex-wrap items-center gap-2">
            <Chip size="sm" variant="soft" color="accent">
              {currentCard.redirectProxy ? '服务器代理下载' : '外部直达链接'}
            </Chip>
            <Chip size="sm" variant="tertiary">
              {VISIBILITY_LABELS[currentCard.visibility] ?? currentCard.visibility}
            </Chip>
            {currentCard.oneTimeLinkEnabled ? (
              <Chip size="sm" variant="soft" color="success">
                支持一次性链接
              </Chip>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {currentCard.redirectProxy ? (
              <a
                href={`/api/downloads/cards/${currentCard.id}/go`}
                className={buttonVariants({ variant: 'primary' })}
              >
                <Download className="size-4" />
                立即下载
              </a>
            ) : currentCard.redirectUrl ? (
              <a
                href={currentCard.redirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'primary' })}
              >
                <ExternalLink className="size-4" />
                前往下载
              </a>
            ) : null}

            {currentCard.oneTimeLinkEnabled ? (
              <Button
                variant="secondary"
                onPress={() => void handleGenerateOneTime(currentCard)}
              >
                <Link2 className="size-4" />
                生成一次性下载链接
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* 一次性链接生成提示 */}
      {oneTimeResult ? (
        <Alert status="success" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>一次性下载链接已生成（{oneTimeResult.title}）</Alert.Title>
            <Alert.Description className="flex flex-col gap-2">
              <code className="break-all rounded-lg bg-surface-secondary px-2 py-1 text-xs">
                {oneTimeResult.url}
              </code>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span>有效期至 {formatDateTime(oneTimeResult.expiresAt)}，使用一次后自动失效。</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    void navigator.clipboard?.writeText(oneTimeResult.url);
                    toast.success('已复制链接');
                  }}
                >
                  <Copy className="size-3.5" />
                  复制
                </Button>
              </div>
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      {/* 上层：层级目录列表（无卡片细线排版） */}
      {childCards.length > 0 ? (
        <section>
          <h2 className="border-b border-separator pb-2.5 text-sm font-semibold text-muted">
            {currentCard ? '下级条目' : '目录导航'}
          </h2>
          <div className="divide-y divide-separator border-b border-separator">
            {childCards.map((card) => (
              <div
                key={card.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <Link
                  href={`/downloads/card/${card.id}`}
                  className="group flex min-w-0 flex-1 items-start gap-3"
                >
                  {card.kind === 'redirect' ? (
                    <Download className="mt-0.5 size-4 shrink-0 text-accent" />
                  ) : (
                    <Folder className="mt-0.5 size-4 shrink-0 text-muted" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-medium text-foreground group-hover:text-accent">
                        {card.title}
                      </span>
                      <Chip size="sm" variant="tertiary">
                        {VISIBILITY_LABELS[card.visibility] ?? card.visibility}
                      </Chip>
                    </div>
                    {card.subtitle ? (
                      <p className="mt-0.5 text-xs text-muted">{card.subtitle}</p>
                    ) : null}
                  </div>
                </Link>

                <div className="flex shrink-0 items-center gap-2">
                  {card.kind === 'redirect' && card.oneTimeLinkEnabled ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onPress={() => void handleGenerateOneTime(card)}
                    >
                      <Link2 className="size-3.5" />
                      一次性链接
                    </Button>
                  ) : null}
                  {card.kind === 'redirect' && card.redirectProxy ? (
                    <a
                      href={`/api/downloads/cards/${card.id}/go`}
                      className={buttonVariants({ size: 'sm', variant: 'secondary' })}
                    >
                      下载
                    </a>
                  ) : card.kind === 'redirect' && card.redirectUrl ? (
                    <a
                      href={card.redirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({ size: 'sm', variant: 'secondary' })}
                    >
                      打开
                    </a>
                  ) : (
                    <Link
                      href={`/downloads/card/${card.id}`}
                      className={buttonVariants({ size: 'sm', variant: 'ghost' })}
                    >
                      进入
                      <ArrowRight className="size-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* 下层：分类托管资源列表（根目录或 resources 类型卡片展示） */}
      {showResourceLibrary ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-separator pb-3">
            <h2 className="text-base font-semibold tracking-tight">社区资源库</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant={selectedCategorySlug === '' ? 'secondary' : 'ghost'}
                onPress={() => {
                  setSelectedCategorySlug('');
                  void loadResources('', 0);
                }}
              >
                全部
              </Button>
              {categories.map((cat) => (
                <Button
                  key={cat.id}
                  size="sm"
                  variant={selectedCategorySlug === cat.slug ? 'secondary' : 'ghost'}
                  onPress={() => {
                    setSelectedCategorySlug(cat.slug);
                    void loadResources(cat.slug, 0);
                  }}
                >
                  {cat.name}
                </Button>
              ))}
            </div>
          </div>

          {resources.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted">
              当前分类下暂无可访问资源。
            </p>
          ) : (
            <div
              className={`divide-y divide-separator border-b border-separator transition-opacity ${
                loadingList ? 'opacity-60' : ''
              }`}
            >
              {resources.map((res) => (
                <div
                  key={res.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleOpenDetail(res.id)}
                        className="cursor-pointer text-left text-[15px] font-semibold text-foreground hover:text-accent"
                      >
                        {res.title}
                      </button>
                      {res.version_label ? (
                        <Chip size="sm" variant="tertiary">
                          {res.version_label}
                        </Chip>
                      ) : null}
                      <Chip size="sm" variant="soft">
                        {VISIBILITY_LABELS[res.policy?.visibility ?? 'login'] ?? '需登录'}
                      </Chip>
                    </div>
                    {res.summary ? (
                      <p className="mt-1 line-clamp-2 text-sm text-muted">{res.summary}</p>
                    ) : null}
                    <p className="mt-1.5 text-xs text-muted tabular-nums">
                      下载 {res.download_count} 次 · 浏览 {res.view_count} 次
                      {res.published_at ? ` · 发布于 ${formatDateTime(res.published_at, false)}` : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={() => void handleOpenDetail(res.id)}
                    >
                      详情与下载
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 ? (
            <div className="flex justify-center pt-2">
              <Pagination size="sm">
                <Pagination.Summary>
                  第 {page} / {totalPages} 页 · 共 {total} 个资源
                </Pagination.Summary>
                <Pagination.Content>
                  <Pagination.Item>
                    <Pagination.Previous
                      isDisabled={page <= 1 || loadingList}
                      onPress={() =>
                        void loadResources(
                          selectedCategorySlug,
                          Math.max(0, (page - 2) * DEFAULT_PAGE_SIZE),
                        )
                      }
                    >
                      <Pagination.PreviousIcon />
                      <span>上一页</span>
                    </Pagination.Previous>
                  </Pagination.Item>
                  <Pagination.Item>
                    <Pagination.Link isActive>{page}</Pagination.Link>
                  </Pagination.Item>
                  <Pagination.Item>
                    <Pagination.Next
                      isDisabled={page >= totalPages || loadingList}
                      onPress={() =>
                        void loadResources(selectedCategorySlug, page * DEFAULT_PAGE_SIZE)
                      }
                    >
                      <span>下一页</span>
                      <Pagination.NextIcon />
                    </Pagination.Next>
                  </Pagination.Item>
                </Pagination.Content>
              </Pagination>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 资源详情 Modal */}
      <Modal.Backdrop isOpen={detailOpen} onOpenChange={setDetailOpen}>
        <Modal.Container size="lg">
          <Modal.Dialog className="sm:max-w-2xl">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>
                {activeResource?.title ?? (detailLoading ? '加载中…' : '资源详情')}
              </Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-4">
              {detailLoading || !activeResource ? (
                <p className="py-6 text-center text-sm text-muted">正在加载资源详情…</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    {activeResource.versionLabel ? (
                      <Chip size="sm" variant="tertiary">{activeResource.versionLabel}</Chip>
                    ) : null}
                    <span className="tabular-nums">下载 {activeResource.downloadCount} 次</span>
                    <span className="tabular-nums">浏览 {activeResource.viewCount} 次</span>
                    <span>
                      来源：{activeResource.sourceType === 'local' ? '本站托管' : '外部网盘/链接'}
                    </span>
                  </div>

                  {activeResource.summary ? (
                    <p className="text-sm font-medium text-foreground">{activeResource.summary}</p>
                  ) : null}

                  {activeResource.descriptionMd ? (
                    <div className="border-t border-separator pt-3">
                      <MarkdownContent content={activeResource.descriptionMd} />
                    </div>
                  ) : null}

                  <Separator />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={`/api/downloads/resources/${activeResource.id}/go`}
                      className={buttonVariants({ variant: 'primary' })}
                    >
                      <Download className="size-4" />
                      开始下载
                    </a>
                    {activeResource.sourceType === 'external' ? (
                      <Button variant="secondary" onPress={() => void handleFetchExtractCode()}>
                        <KeyRound className="size-4" />
                        查看提取码
                      </Button>
                    ) : null}
                  </div>

                  {extractCode ? (
                    <Alert status="accent" className="rounded-xl shadow-none">
                      <Alert.Indicator />
                      <Alert.Content>
                        <Alert.Title>提取码</Alert.Title>
                        <Alert.Description>
                          <code className="text-sm font-semibold">{extractCode}</code>
                        </Alert.Description>
                      </Alert.Content>
                    </Alert>
                  ) : null}

                  {auth ? (
                    <Disclosure>
                      <Disclosure.Heading>
                        <Button slot="trigger" size="sm" variant="ghost" className="text-muted">
                          <Flag className="size-3.5" />
                          反馈链接失效
                        </Button>
                      </Disclosure.Heading>
                      <Disclosure.Content>
                        <Disclosure.Body className="flex flex-col gap-2 pt-2">
                          <TextField fullWidth aria-label="失效原因">
                            <Input
                              variant="secondary"
                              value={reportReason}
                              onChange={(e) => setReportReason(e.target.value)}
                              placeholder="可选：简要说明失效情况（如链接过期、提取码错误）"
                            />
                          </TextField>
                          <div className="flex justify-end">
                            <Button
                              variant="secondary"
                              isDisabled={reporting}
                              onPress={() => void handleReport()}
                            >
                              {reporting ? '提交中…' : '提交反馈'}
                            </Button>
                          </div>
                        </Disclosure.Body>
                      </Disclosure.Content>
                    </Disclosure>
                  ) : null}
                </>
              )}
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      {/* 管理员发布资源 Modal */}
      <Modal.Backdrop isOpen={publishOpen} onOpenChange={setPublishOpen}>
        <Modal.Container size="lg">
          <Modal.Dialog className="sm:max-w-xl">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>发布下载资源</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  fullWidth
                  selectedKey={pubCategory}
                  onSelectionChange={(k) => setPubCategory(String(k))}
                  placeholder="选择分类"
                >
                  <Label>分类</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {categories.map((cat) => (
                        <ListBox.Item key={cat.slug} id={cat.slug} textValue={cat.name}>
                          {cat.name}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      ))}
                    </ListBox>
                  </Select.Popover>
                </Select>

                <Select
                  fullWidth
                  selectedKey={pubVisibility}
                  onSelectionChange={(k) => setPubVisibility(String(k) as typeof pubVisibility)}
                >
                  <Label>可见度</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item id="public" textValue="公开">
                        公开（访客可下）
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                      <ListBox.Item id="login" textValue="需登录">
                        需登录
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                      <ListBox.Item id="invite" textValue="需注册码">
                        需绑定注册码
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <TextField fullWidth className="sm:col-span-2">
                  <Label>资源标题</Label>
                  <Input
                    variant="secondary"
                    value={pubTitle}
                    onChange={(e) => setPubTitle(e.target.value)}
                    placeholder="最多 80 字"
                  />
                </TextField>
                <TextField fullWidth>
                  <Label>版本标签</Label>
                  <Input
                    variant="secondary"
                    value={pubVersion}
                    onChange={(e) => setPubVersion(e.target.value)}
                    placeholder="如 v1.2.0"
                  />
                </TextField>
              </div>

              <TextField fullWidth>
                <Label>一句话简介</Label>
                <Input
                  variant="secondary"
                  value={pubSummary}
                  onChange={(e) => setPubSummary(e.target.value)}
                />
              </TextField>

              <TextField fullWidth>
                <Label>详细说明（Markdown）</Label>
                <TextArea
                  variant="secondary"
                  rows={4}
                  value={pubDescription}
                  onChange={(e) => setPubDescription(e.target.value)}
                />
              </TextField>

              <Select
                fullWidth
                selectedKey={pubSourceType}
                onSelectionChange={(k) => setPubSourceType(String(k) as 'external' | 'local')}
              >
                <Label>资源来源</Label>
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    <ListBox.Item id="external" textValue="外部链接">
                      外部链接 / 网盘
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                    <ListBox.Item id="local" textValue="上传本地文件">
                      上传至本站存储（≤50MB）
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                  </ListBox>
                </Select.Popover>
              </Select>

              {pubSourceType === 'external' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <TextField fullWidth className="sm:col-span-2">
                    <Label>主下载链接</Label>
                    <Input
                      variant="secondary"
                      value={pubLinkUrl}
                      onChange={(e) => setPubLinkUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </TextField>
                  <TextField fullWidth>
                    <Label>提取码（可选）</Label>
                    <Input
                      variant="secondary"
                      value={pubExtractCode}
                      onChange={(e) => setPubExtractCode(e.target.value)}
                    />
                  </TextField>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <input
                    ref={uploadFileRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => setPubFile(e.target.files?.[0] ?? null)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => uploadFileRef.current?.click()}
                  >
                    <Upload className="size-4" />
                    选择文件
                  </Button>
                  <span className="truncate text-xs text-muted">
                    {pubFile ? pubFile.name : '未选择文件'}
                  </span>
                </div>
              )}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onPress={() => setPublishOpen(false)}>
                取消
              </Button>
              <Button
                variant="primary"
                isDisabled={pubSubmitting}
                onPress={() => void handlePublish()}
              >
                {pubSubmitting ? '提交中…' : '发布'}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </div>
  );
}
