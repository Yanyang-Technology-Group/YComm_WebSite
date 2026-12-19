import { describe, expect, it } from 'vitest';
import { renderMarkdown, stripMarkdown } from './markdown';

describe('markdown renderer', () => {
  it('escapes raw HTML and blocks XSS protocols', () => {
    const html = renderMarkdown('<script>alert(1)</script> [x](javascript:alert(2)) ![y](data:text/html,bad)');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('<img');
  });

  it('renders headings, quotes, lists, and fenced code blocks', () => {
    const md = [
      '### 标题',
      '',
      '> 引用内容',
      '',
      '- 条目一',
      '- 条目二',
      '',
      '```ts',
      'const x = 1 < 2;',
      '```',
    ].join('\n');
    const html = renderMarkdown(md);
    expect(html).toContain('<h3>标题</h3>');
    expect(html).toContain('<blockquote>引用内容</blockquote>');
    expect(html).toContain('<ul><li>条目一</li><li>条目二</li></ul>');
    expect(html).toContain('<pre><code class="language-ts">const x = 1 &lt; 2;</code></pre>');
  });

  it('renders uploaded videos with playback and poster endpoints', () => {
    const html = renderMarkdown('![演示](/api/uploads/videos/abcdef123456.mp4)');
    expect(html).toContain('<video');
    expect(html).toContain('src="/api/uploads/videos/abcdef123456.mp4/playback"');
    expect(html).toContain('poster="/api/uploads/videos/abcdef123456.mp4/poster"');
  });

  it('renders external links safely', () => {
    const html = renderMarkdown('[晏阳](https://example.com)');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
  });

  it('strips markdown syntax for excerpts', () => {
    expect(stripMarkdown('### 你好\n**世界** `code` [链接](https://a.com)')).toBe('你好 世界 code 链接');
  });
});
