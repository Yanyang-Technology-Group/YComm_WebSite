import { sanitizeHref } from './format';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(text: string): string {
  return escapeHtml(text);
}

function isVideoUrl(url: string): boolean {
  const path = url.split('?')[0]?.toLowerCase() ?? '';
  return (
    /^\/api\/uploads\/videos\/[a-z0-9_-]+(\.(mp4|webm|mov))?(\/playback)?$/i.test(path) ||
    /\.(mp4|webm|mov)$/i.test(path)
  );
}

function renderVideoTag(url: string, alt: string): string {
  const uploadMatch = url.match(/^\/api\/uploads\/videos\/([A-Za-z0-9_-]{8,64}\.(?:mp4|webm|mov))$/i);
  const src = uploadMatch ? `/api/uploads/videos/${uploadMatch[1]}/playback` : url;
  const posterAttr = uploadMatch ? ` poster="${escapeAttr(`/api/uploads/videos/${uploadMatch[1]}/poster`)}"` : '';
  return `<video src="${escapeAttr(src)}"${posterAttr} controls preload="metadata" aria-label="${escapeAttr(alt || '视频')}"></video>`;
}

function renderInline(raw: string): string {
  const tokens: string[] = [];
  const stash = (html: string) => {
    const token = `@@MD_TOK_${tokens.length}@@`;
    tokens.push(html);
    return token;
  };

  let text = escapeHtml(raw);

  // Inline code first so markdown syntax inside backticks is untouched.
  text = text.replace(/`([^`\n]+)`/g, (_m, code: string) => stash(`<code>${code}</code>`));

  // Images / embedded videos: ![alt](url)
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, alt: string, rawUrl: string) => {
    const unescaped = rawUrl.replace(/&amp;/g, '&');
    const safeUrl = sanitizeHref(unescaped, false);
    if (!safeUrl) return '';
    if (isVideoUrl(safeUrl)) {
      return stash(renderVideoTag(safeUrl, alt));
    }
    return stash(`<img src="${escapeAttr(safeUrl)}" alt="${escapeAttr(alt)}" loading="lazy" />`);
  });

  // Links: [label](url)
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, rawUrl: string) => {
    const unescaped = rawUrl.replace(/&amp;/g, '&');
    const safeUrl = sanitizeHref(unescaped, true);
    if (!safeUrl) return label;
    const isExternal = /^https?:/i.test(safeUrl);
    const rel = isExternal ? ' target="_blank" rel="noopener noreferrer nofollow"' : '';
    return stash(`<a href="${escapeAttr(safeUrl)}"${rel}>${label}</a>`);
  });

  // Bold, italic, strikethrough.
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  text = text.replace(/(^|[\s(（])\*([^*\n]+)\*/g, '$1<em>$2</em>');

  // Restore stashed tokens.
  text = text.replace(/@@MD_TOK_(\d+)@@/g, (_m, indexStr: string) => tokens[Number(indexStr)] ?? '');
  return text;
}

/**
 * Pure, XSS-safe Markdown-to-HTML renderer.
 * Raw HTML is ALWAYS escaped before Markdown rules run; URLs pass `sanitizeHref`.
 */
export function renderMarkdown(source: string | null | undefined): string {
  if (!source) return '';
  const normalized = source.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const out: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';

    // Fenced code block
    const fenceMatch = line.match(/^```([A-Za-z0-9_-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] ?? '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').match(/^```\s*$/)) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      i += 1; // skip closing fence
      const langClass = lang ? ` class="language-${escapeAttr(lang)}"` : '';
      out.push(`<pre><code${langClass}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Blank line
    if (line.trim() === '') {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      out.push('<hr />');
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 3;
      const tag = level <= 2 ? 'h2' : level === 3 ? 'h3' : 'h4';
      out.push(`<${tag}>${renderInline(headingMatch[2] ?? '')}</${tag}>`);
      i += 1;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i] ?? '')) {
        quoteLines.push((lines[i] ?? '').replace(/^>\s?/, ''));
        i += 1;
      }
      out.push(`<blockquote>${quoteLines.map((q) => renderInline(q)).join('<br />')}</blockquote>`);
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i] ?? '')) {
        items.push(`<li>${renderInline((lines[i] ?? '').replace(/^[-*+]\s+/, ''))}</li>`);
        i += 1;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i] ?? '')) {
        items.push(`<li>${renderInline((lines[i] ?? '').replace(/^\d+\.\s+/, ''))}</li>`);
        i += 1;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (join consecutive non-special lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i] ?? '';
      if (
        current.trim() === '' ||
        /^```/.test(current) ||
        /^#{1,4}\s+/.test(current) ||
        /^>\s?/.test(current) ||
        /^[-*+]\s+/.test(current) ||
        /^\d+\.\s+/.test(current) ||
        /^(-{3,}|\*{3,}|_{3,})\s*$/.test(current.trim())
      ) {
        break;
      }
      paraLines.push(current);
      i += 1;
    }
    out.push(`<p>${paraLines.map((p) => renderInline(p)).join('<br />')}</p>`);
  }

  return out.join('\n');
}

/** Plain text excerpt generator for topic lists and search previews. */
export function stripMarkdown(source: string | null | undefined): string {
  if (!source) return '';
  return source
    .replace(/```[\s\S]*?```/g, ' [代码] ')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1 ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
