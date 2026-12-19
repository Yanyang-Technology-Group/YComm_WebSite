'use client';

import { useEffect, useRef, useState } from 'react';
import { useApp } from './AppProviders';

interface CaptchaWidgetProps {
  onTokenChange: (token: string) => void;
  resetSignal?: number;
}

const loadedScripts = new Set<string>();

function loadScriptOnce(src: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (loadedScripts.has(src)) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`) as HTMLScriptElement | null;
    if (existing) {
      loadedScripts.add(src);
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.addEventListener('load', () => {
      loadedScripts.add(src);
      resolve();
    });
    script.addEventListener('error', () => reject(new Error('无法加载人机验证组件')));
    document.head.appendChild(script);
  });
}

export function CaptchaWidget({ onTokenChange, resetSignal = 0 }: CaptchaWidgetProps) {
  const { siteConfig } = useApp();
  const captcha = siteConfig.captcha;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!captcha || !hostRef.current) return;
    let cancelled = false;
    const container = hostRef.current;

    void loadScriptOnce(captcha.script)
      .then(() => {
        if (cancelled) return;
        container.innerHTML = '';
        const widget = document.createElement('cap-widget');
        widget.setAttribute('data-cap-api-endpoint', captcha.widgetApi);

        const onSolve = (event: Event) => {
          const detail = (event as CustomEvent<{ token?: string }>).detail;
          onTokenChange(detail?.token ?? '');
        };
        const onClear = () => onTokenChange('');
        widget.addEventListener('solve', onSolve);
        widget.addEventListener('error', onClear);
        widget.addEventListener('reset', onClear);
        container.appendChild(widget);
      })
      .catch(() => {
        if (!cancelled) setLoadError('人机验证脚本加载失败，请刷新重试');
      });

    return () => {
      cancelled = true;
      container.innerHTML = '';
    };
  }, [captcha, onTokenChange, resetSignal]);

  if (!captcha) return null;

  return (
    <div className="flex flex-col gap-1.5">
      <div ref={hostRef} className="min-h-12" />
      {loadError ? <p className="text-xs text-danger">{loadError}</p> : null}
    </div>
  );
}
