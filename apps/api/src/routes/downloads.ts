import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { getDb } from '@ycomm/db';
import { errors } from '@ycomm/kernel';
import { PERMISSION } from '@ycomm/config';
import { assertCanViewResource, assertPermission, assertSubjectCanAct } from '@ycomm/access';
import {
  addLink,
  authorizedExtractCode,
  authorizedFetch,
  createResource,
  getCategoryBySlug,
  getResource,
  getResourceIdByLink,
  listPublishedResources,
  listVisibleCategories,
  listVisibleCards,
  getCard,
  createOneTimeLink,
  redeemOneTimeLink,
  type CardRow,
  openLocalFile,
  removeLink,
  reportDeadLink,
  reportDeadLinkByResource,
  saveLocalFile,
  updateResourceMetadata,
  withdrawResource,
} from '@ycomm/downloads';
import { decide, listQueued } from '@ycomm/moderation';
import type { AppVariables } from '../context';
import { clientIp, sessionAuth } from '../middleware/session';
import { requirePermission } from '../middleware/permission';
import { rateLimitByUser } from '../middleware/rate-limit';
import { parseRange } from '../middleware/range';
import { parseBody } from './forum';

const createResourceSchema = z.object({
  categorySlug: z.string().min(1),
  title: z.string().min(1).max(80),
  summary: z.string().max(300).optional(),
  description: z.string().max(20_000).optional(),
  versionLabel: z.string().max(40).optional(),
  sourceType: z.enum(['external', 'local']).default('external'),
  /** 管理员设置公开性：public=访客可下，login=仅会员，invite=需邀请码。 */
  visibility: z.enum(['public', 'login', 'invite']).default('login'),
});

const addLinkSchema = z.object({
  kind: z.enum(['primary', 'mirror']).optional(),
  sourceType: z.enum(['external', 'local']),
  url: z.string().optional(),
  extractCode: z.string().max(32).optional(),
  localPath: z.string().optional(),
  fileName: z.string().optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
});

const decideSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  note: z.string().max(500).optional(),
});

const reportSchema = z.object({ reason: z.string().max(300).optional() });

export function downloadsRoutes(): Hono<{ Variables: AppVariables }> {
  const router = new Hono<{ Variables: AppVariables }>();
  router.use('*', sessionAuth);

  router.get('/categories', async (c) => {
    const handle = await getDb();
    const categories = await listVisibleCategories(handle.db, c.get('auth')?.subject ?? null);
    return c.json({ ok: true, data: { categories } });
  });

  router.get('/cards', async (c) => {
    const handle = await getDb();
    const subject = c.get('auth')?.subject ?? null;
    // 返回全部层级的可见卡片（扁平），前端按 parentId 组树 —— 支持无限套娃。
    const cards = await listVisibleCards(handle.db, subject);
    return c.json({
      ok: true,
      data: {
        cards: cards.map((card) => ({
          id: card.id,
          parentId: card.parent_id,
          title: card.title,
          subtitle: card.subtitle,
          subtitleUrl: card.subtitle_url,
          kind: card.kind,
          redirectUrl: card.redirect_proxy ? null : card.redirect_url,
          redirectProxy: card.redirect_proxy,
          oneTimeLinkEnabled: card.one_time_link_enabled,
          // 可见度对外展示（公开 / 需登录 / 需注册码 / 仅管理员）
          visibility: card.visibility,
          w: card.w,
          h: card.h,
          position: card.position,
          createdAt: card.created_at.toISOString(),
        })),
      },
    });
  });

  router.post('/cards/:cardId/one-time-links', rateLimitByUser('downloadBurst'), async (c) => {
    const handle = await getDb();
    const subject = c.get('auth')?.subject ?? null;
    assertSubjectCanAct(subject);
    const cards = await listVisibleCards(handle.db, subject);
    const card = cards.find((entry) => entry.id === c.req.param('cardId'));
    if (!card || card.kind !== 'redirect' || !card.redirect_url || !card.one_time_link_enabled) {
      throw errors.notFound('一次性下载链接未开启');
    }
    const ticket = await createOneTimeLink(handle.db, card.id);
    c.header('Cache-Control', 'private, no-store');
    return c.json({ ok: true, data: {
      url: `/api/downloads/one-time?token=${ticket.token}`, expiresAt: ticket.expiresAt.toISOString(),
    } }, 201);
  });

  router.on(['GET', 'HEAD'], '/one-time', async (c) => {
    c.header('Cache-Control', 'private, no-store');
    c.header('Referrer-Policy', 'no-referrer');
    const handle = await getDb();
    const cardId = await redeemOneTimeLink(handle.db, c.req.query('token') ?? '', c.req.method !== 'HEAD');
    const card = cardId ? await getCard(handle.db, cardId) : null;
    if (!card || card.status !== 'approved' || card.kind !== 'redirect' || !card.redirect_url || !card.one_time_link_enabled) {
      return c.json({ ok: false, error: { code: 'DOWNLOAD_LINK_EXPIRED', message: '一次性下载链接已使用、已过期或已关闭，请重新复制' } }, 410);
    }
    return proxyCardDownload(c, card);
  });

  router.on(['GET', 'HEAD'], '/cards/:cardId/go', async (c) => {
    const handle = await getDb();
    const card = await getCard(handle.db, c.req.param('cardId'));
    if (!card || card.kind !== 'redirect' || !card.redirect_proxy || !card.redirect_url) {
      throw errors.notFound('加密跳转卡片不存在');
    }
    const subject = c.get('auth')?.subject ?? null;
    const visibleCards = await listVisibleCards(handle.db, subject);
    if (!visibleCards.some((entry) => entry.id === card.id)) throw errors.notFound('卡片不存在');

    return proxyCardDownload(c, card);
  });

  router.get('/resources', async (c) => {
    const handle = await getDb();
    const subject = c.get('auth')?.subject ?? null;
    const result = await listPublishedResources(handle.db, subject, {
      categoryId: c.req.query('categoryId'),
      offset: Number.parseInt(c.req.query('offset') ?? '0', 10) || 0,
      limit: Math.min(Number.parseInt(c.req.query('limit') ?? '20', 10) || 20, 100),
    });
    return c.json({ ok: true, data: result });
  });

  router.get('/resources/:resourceId', async (c) => {
    const handle = await getDb();
    const subject = c.get('auth')?.subject ?? null;
    const resource = await getResource(handle.db, c.req.param('resourceId'));
    if (!resource) throw errors.notFound('资源不存在');
    assertSubjectCanAct(subject);
    await assertCanViewResource(handle.db, subject, { type: 'download_resource', id: resource.id, policy: resource.policy });
    assertPermission(subject, PERMISSION.DOWNLOAD_RESOURCE_VIEW);
    return c.json({ ok: true, data: { resource: publicResource(resource) } });
  });

  // ---- publishing (admin uploads, owner self-publish) -------------------
  router.post('/resources', requirePermission(PERMISSION.DOWNLOAD_RESOURCE_CREATE), async (c) => {
    const body = await parseBody(c, createResourceSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();

    const category = await getCategoryBySlug(handle.db, body.categorySlug);
    if (!category) throw errors.notFound('分类不存在');

    const { parseAccessPolicy } = await import('@ycomm/config');
    const resource = await createResource(handle.db, {
      categoryId: category.id,
      authorId: auth.userId,
      authorRole: auth.subject.role,
      title: body.title,
      summary: body.summary,
      descriptionMd: body.description,
      versionLabel: body.versionLabel,
      sourceType: body.sourceType,
      policy: parseAccessPolicy({ visibility: body.visibility }),
    });

    return c.json({ ok: true, data: { resource: publicResource(resource) } }, 201);
  });

  router.patch('/resources/:resourceId', requirePermission(PERMISSION.DOWNLOAD_RESOURCE_EDIT_OWN), async (c) => {
    const body = await parseBody(
      c,
      z.object({
        title: z.string().min(1).max(80).optional(),
        summary: z.string().max(300).optional(),
        description: z.string().max(20_000).optional(),
        versionLabel: z.string().max(40).nullable().optional(),
        categorySlug: z.string().optional(),
        visibility: z.enum(['public', 'login', 'invite']).optional(),
      }),
    );
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();

    const current = await getResource(handle.db, c.req.param('resourceId'));
    if (!current) throw errors.notFound('资源不存在');
    await assertAuthorOrOwner(current, auth.userId, auth.subject.role);

    const categoryId = body.categorySlug ? (await getCategoryBySlug(handle.db, body.categorySlug))?.id : undefined;
    const { parseAccessPolicy } = await import('@ycomm/config');
    const updated = await updateResourceMetadata(handle.db, current.id, {
      title: body.title,
      summary: body.summary,
      descriptionMd: body.description,
      versionLabel: body.versionLabel,
      categoryId,
      policy: body.visibility !== undefined ? parseAccessPolicy({ visibility: body.visibility }) : undefined,
    });
    return c.json({ ok: true, data: { resource: publicResource({ ...current, ...updated }) } });
  });

  router.post('/resources/:resourceId/withdraw', requirePermission(PERMISSION.DOWNLOAD_RESOURCE_EDIT_OWN), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const current = await getResource(handle.db, c.req.param('resourceId'));
    if (!current) throw errors.notFound('资源不存在');
    await assertAuthorOrOwner(current, auth.userId, auth.subject.role);
    await withdrawResource(handle.db, current.id);
    return c.json({ ok: true, data: null });
  });

  // ---- links ------------------------------------------------------------
  router.post('/resources/:resourceId/links', requirePermission(PERMISSION.DOWNLOAD_RESOURCE_EDIT_OWN), async (c) => {
    const body = await parseBody(c, addLinkSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const current = await getResource(handle.db, c.req.param('resourceId'));
    if (!current) throw errors.notFound('资源不存在');
    await assertAuthorOrOwner(current, auth.userId, auth.subject.role);

    const link = await addLink(handle.db, {
      resourceId: current.id,
      kind: body.kind,
      sourceType: body.sourceType,
      url: body.url,
      extractCode: body.extractCode,
      localPath: body.localPath,
      fileName: body.fileName,
      sizeBytes: body.sizeBytes,
    });
    // The URL never travels back to the client.
    return c.json({ ok: true, data: { link: { id: link.id, kind: link.kind, source_type: link.source_type, status: link.status } } });
  });

  router.post('/resources/:resourceId/upload', requirePermission(PERMISSION.DOWNLOAD_RESOURCE_CREATE), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const current = await getResource(handle.db, c.req.param('resourceId'));
    if (!current) throw errors.notFound('资源不存在');
    await assertAuthorOrOwner(current, auth.userId, auth.subject.role);

    const form = await c.req.formData().catch(() => null);
    const file = form?.get('file');
    if (!file || typeof file === 'string') {
      throw errors.validation({ issues: [{ path: 'file', message: '缺少上传文件' }] });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = saveLocalFile(buffer, { kind: 'resource', originalName: file.name });

    await addLink(handle.db, {
      resourceId: current.id,
      sourceType: 'local',
      localPath: saved.localPath,
      fileName: saved.fileName,
      sizeBytes: saved.sizeBytes,
    });
    return c.json({ ok: true, data: { file: { name: saved.fileName, size: saved.sizeBytes } } }, 201);
  });

  router.delete('/links/:linkId', requirePermission(PERMISSION.DOWNLOAD_RESOURCE_EDIT_OWN), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const resourceId = await getResourceIdByLink(handle.db, c.req.param('linkId'));
    if (!resourceId) throw errors.notFound('链接不存在');
    const current = await getResource(handle.db, resourceId);
    if (!current) throw errors.notFound('资源不存在');
    await assertAuthorOrOwner(current, auth.userId, auth.subject.role);
    await removeLink(handle.db, c.req.param('linkId'));
    return c.json({ ok: true, data: null });
  });

  router.post('/links/:linkId/report', requirePermission(PERMISSION.DOWNLOAD_LINK_REPORT), rateLimitByUser('report'), async (c) => {
    const body = await parseBody(c, reportSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    await reportDeadLink(handle.db, { linkId: c.req.param('linkId'), reporterId: auth.userId, reason: body.reason });
    return c.json({ ok: true, data: null });
  });

  router.post('/resources/:resourceId/report', requirePermission(PERMISSION.DOWNLOAD_LINK_REPORT), rateLimitByUser('report'), async (c) => {
    const body = await parseBody(c, reportSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    await reportDeadLinkByResource(handle.db, {
      resourceId: c.req.param('resourceId'),
      reporterId: auth.userId,
      reason: body.reason,
    });
    return c.json({ ok: true, data: null });
  });

  // ---- the gated fetch --------------------------------------------------
  router.get('/resources/:resourceId/go', async (c) => {
    const handle = await getDb();
    const subject = c.get('auth')?.subject ?? null;

    const outcome = await authorizedFetch(handle.db, subject, c.req.param('resourceId'), {
      ip: clientIp(c),
      userAgent: c.req.header('user-agent'),
    });

    if (outcome.kind === 'external') {
      if (c.req.query('resolve') === '1') return c.json({ ok: true, data: { externalUrl: outcome.url } });
      // Redirect: the URL itself is never handed to client scripts.
      return c.redirect(outcome.url, 302);
    }

    const file = openLocalFile(outcome.localPath, parseRange(c.req.header('range'), outcome.sizeBytes ?? undefined));
    const disposition = `attachment; filename*=UTF-8''${encodeURIComponent(outcome.fileName)}`;
    if (file.size === file.end - file.start + 1 && !c.req.header('range')) {
      c.header('Content-Length', String(file.size));
    } else {
      c.header('Content-Range', `bytes ${file.start}-${file.end}/${file.size}`);
      c.status(206);
    }
    c.header('Content-Type', 'application/octet-stream');
    c.header('Content-Disposition', disposition);
    c.header('Accept-Ranges', 'bytes');
    return c.body(file.stream as never);
  });

  router.get('/resources/:resourceId/extract-code', async (c) => {
    const handle = await getDb();
    const subject = c.get('auth')?.subject ?? null;
    const code = await authorizedExtractCode(handle.db, subject, c.req.param('resourceId'));
    return c.json({ ok: true, data: { extractCode: code } });
  });

  // ---- review decisions shared with the moderation queue ----------------
  router.post('/moderation/:itemId/decide', requirePermission(PERMISSION.DOWNLOAD_RESOURCE_AUDIT), async (c) => {
    const body = await parseBody(c, decideSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const items = await listQueued(handle.db, {});
    const item = items.find((entry) => entry.id === c.req.param('itemId'));
    if (!item || (item.target_type !== 'download_resource' && item.target_type !== 'download_link')) {
      throw errors.notFound('审核项不存在');
    }
    await decide(handle.db, item.id, { decision: body.decision, by: auth.userId, note: body.note });
    return c.json({ ok: true, data: null });
  });

  return router;
}

/** Author (uploader) or staff override for resource edits. */
async function assertAuthorOrOwner(
  resource: { author_id: string },
  userId: string,
  role: 'member' | 'admin' | 'owner',
): Promise<void> {
  if (resource.author_id === userId || role === 'owner') return;
  throw errors.forbidden('只能编辑自己上传的资源');
}

/** Strip anything sensitive (links stay in the DB; policies stay server-side). */
function publicResource(resource: {
  id: string;
  category_id: string;
  author_id: string;
  title: string;
  summary: string;
  description_md: string;
  cover_path: string | null;
  version_label: string | null;
  source_type: string;
  status: string;
  download_count: number;
  view_count: number;
  published_at: Date | null;
  created_at: Date;
}) {
  return {
    id: resource.id,
    categoryId: resource.category_id,
    authorId: resource.author_id,
    title: resource.title,
    summary: resource.summary,
    descriptionMd: resource.description_md,
    versionLabel: resource.version_label,
    sourceType: resource.source_type,
    status: resource.status,
    downloadCount: resource.download_count,
    viewCount: resource.view_count,
    publishedAt: resource.published_at,
    createdAt: resource.created_at,
  };
}

// Range 解析与视频上传共用同一份实现（见 ../middleware/range）。

async function proxyCardDownload(c: Context<{ Variables: AppVariables }>, card: CardRow): Promise<Response> {
  let target: URL;
  try {
    target = new URL(card.redirect_url!);
  } catch {
    throw errors.notFound('跳转地址无效');
  }
  if (target.protocol !== 'https:' && target.protocol !== 'http:') throw errors.notFound('跳转地址无效');

  let upstream: Response;
  const controller = new AbortController();
  // Limit connection/header wait without aborting large downloads after 30 seconds.
  const headerTimeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const forwardedHeaders: Record<string, string> = { 'accept-encoding': 'identity' };
    for (const name of ['range', 'if-range', 'if-match', 'if-none-match', 'if-modified-since', 'if-unmodified-since']) {
      const value = c.req.header(name);
      if (value) forwardedHeaders[name] = value;
    }
    upstream = await fetch(target, {
      method: c.req.method,
      headers: forwardedHeaders,
      // Follow redirects on the server so CDN URLs never appear in Location headers.
      redirect: 'follow',
      signal: AbortSignal.any([controller.signal, c.req.raw.signal]),
    });
  } catch {
    throw errors.notFound('目标下载暂时无法访问');
  } finally {
    clearTimeout(headerTimeout);
  }

  if (upstream.status >= 400 && upstream.status !== 416) {
    await upstream.body?.cancel();
    throw errors.notFound('目标下载暂时无法访问');
  }

  c.header('Cache-Control', 'private, no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'no-referrer');
  for (const header of [
    'content-type', 'content-length', 'accept-ranges', 'content-range',
    'etag', 'last-modified',
  ]) {
    const value = upstream.headers.get(header);
    if (value) c.header(header, value);
  }
  const contentDisposition = upstream.headers.get('content-disposition');
  if (contentDisposition) {
    c.header('Content-Disposition', contentDisposition);
  } else {
    const lastPathSegment = new URL(upstream.url || target).pathname.split('/').pop() ?? '';
    let fileName = lastPathSegment;
    try { fileName = decodeURIComponent(lastPathSegment); } catch { /* Keep the encoded segment. */ }
    fileName = Array.from(fileName, (character) => {
      const code = character.charCodeAt(0);
      return code < 0x20 || code === 0x7f || character === '/' || character === '\\' ? '_' : character;
    }).join('').trim().slice(0, 180) || 'download';
    c.header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  }
  if (!upstream.body) return c.body(null, upstream.status as never);
  return c.body(upstream.body, upstream.status as never);
}
