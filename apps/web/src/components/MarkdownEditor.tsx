'use client';

import { useRef, useState } from 'react';
import { Button, Tabs, TextArea, toast } from '@heroui/react';
import { Bold, Code, ImagePlus, Link2, Quote, Video } from 'lucide-react';
import { apiUpload, getErrorMessage } from '../lib/api-client';
import { MarkdownContent } from './MarkdownContent';

interface MarkdownEditorProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  ariaLabel?: string;
  allowMediaUpload?: boolean;
}

export function MarkdownEditor({
  value,
  onChange,
  placeholder = '支持 Markdown 语法：标题、引用、代码块、图片与视频…',
  rows = 6,
  maxLength = 100_000,
  ariaLabel = 'Markdown 内容编辑器',
  allowMediaUpload = true,
}: MarkdownEditorProps) {
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [uploading, setUploading] = useState<'image' | 'video' | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const insertSnippet = (before: string, after = '', placeholderText = '') => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${placeholderText}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholderText;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + before.length + selected.length + after.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleUpload = async (kind: 'image' | 'video', file: File | undefined) => {
    if (!file) return;
    setUploading(kind);
    try {
      const endpoint = kind === 'image' ? '/api/uploads/images' : '/api/uploads/videos';
      const data = await apiUpload<{ url: string }>(endpoint, file, 'file');
      const alt = file.name.replace(/[[\]()]/g, '').slice(0, 40) || (kind === 'image' ? '图片' : '视频');
      insertSnippet(`\n![${alt}](${data.url})\n`);
      toast.success(kind === 'image' ? '图片已上传并插入' : '视频已上传并插入');
    } catch (error) {
      toast.danger(getErrorMessage(error, kind === 'image' ? '图片上传失败' : '视频上传失败'));
    } finally {
      setUploading(null);
      if (imageInputRef.current) imageInputRef.current.value = '';
      if (videoInputRef.current) videoInputRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Tabs
        selectedKey={tab}
        onSelectionChange={(key) => setTab(key === 'preview' ? 'preview' : 'write')}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-separator pb-2">
          <Tabs.ListContainer>
            <Tabs.List aria-label="编辑模式">
              <Tabs.Tab id="write">
                撰写
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="preview">
                预览
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>

          {tab === 'write' ? (
            <div className="flex flex-wrap items-center gap-0.5">
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                aria-label="加粗"
                onPress={() => insertSnippet('**', '**', '加粗文字')}
              >
                <Bold className="size-3.5" />
              </Button>
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                aria-label="引用"
                onPress={() => insertSnippet('\n> ', '', '引用内容')}
              >
                <Quote className="size-3.5" />
              </Button>
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                aria-label="代码块"
                onPress={() => insertSnippet('\n```\n', '\n```\n', '代码')}
              >
                <Code className="size-3.5" />
              </Button>
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                aria-label="插入链接"
                onPress={() => insertSnippet('[', '](https://)', '链接文字')}
              >
                <Link2 className="size-3.5" />
              </Button>

              {allowMediaUpload ? (
                <>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => void handleUpload('image', e.target.files?.[0])}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    isDisabled={uploading !== null}
                    onPress={() => imageInputRef.current?.click()}
                  >
                    <ImagePlus className="size-3.5" />
                    <span className="hidden sm:inline">
                      {uploading === 'image' ? '上传中…' : '图片'}
                    </span>
                  </Button>
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    className="hidden"
                    onChange={(e) => void handleUpload('video', e.target.files?.[0])}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    isDisabled={uploading !== null}
                    onPress={() => videoInputRef.current?.click()}
                  >
                    <Video className="size-3.5" />
                    <span className="hidden sm:inline">
                      {uploading === 'video' ? '处理中…' : '视频'}
                    </span>
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        <Tabs.Panel id="write" className="pt-2">
          <TextArea
            ref={textareaRef}
            aria-label={ariaLabel}
            variant="secondary"
            fullWidth
            rows={rows}
            maxLength={maxLength}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="min-h-32 resize-y font-sans text-sm leading-relaxed"
          />
        </Tabs.Panel>
        <Tabs.Panel id="preview" className="pt-2">
          <div className="min-h-32 border-b border-separator bg-surface-secondary/40 px-4 py-3 rounded-xl">
            {value.trim() ? (
              <MarkdownContent content={value} />
            ) : (
              <p className="text-sm text-muted">暂无预览内容</p>
            )}
          </div>
        </Tabs.Panel>
      </Tabs>
    </div>
  );
}
