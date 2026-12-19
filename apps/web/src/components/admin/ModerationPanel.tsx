'use client';

import { useEffect, useState } from 'react';
import { Button, Chip, Input, Spinner, TextField, toast } from '@heroui/react';
import { Check, RefreshCw, X } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import { formatDateTime } from '../../lib/format';
import type { ModerationQueueItem } from '../../lib/types';

export function ModerationPanel() {
  const [items, setItems] = useState<ModerationQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: ModerationQueueItem[] }>('/api/admin/moderation?limit=50');
      setItems(res.items ?? []);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const decide = async (itemId: string, decision: 'approve' | 'reject') => {
    setBusyId(itemId);
    try {
      const note = notes[itemId]?.trim();
      await apiFetch(`/api/admin/moderation/${itemId}/decide`, {
        method: 'POST',
        body: { decision, ...(note ? { note } : {}) },
      });
      toast.success(decision === 'approve' ? '已审核通过' : '已驳回');
      setItems((prev) => prev.filter((item) => item.id !== itemId));
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-separator pb-3">
        <div>
          <h2 className="text-base font-semibold">待审队列</h2>
          <p className="text-xs text-muted">审核论坛主题、回复、下载资源与失效链接举报。</p>
        </div>
        <Button size="sm" variant="secondary" onPress={() => void load()} isDisabled={loading}>
          <RefreshCw className="size-3.5" />
          刷新
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Spinner size="sm" />
        </div>
      ) : items.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">当前没有待审核条目</p>
      ) : (
        <div className="divide-y divide-separator border-b border-separator">
          {items.map((item) => (
            <div key={item.id} className="flex flex-col gap-3 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Chip size="sm" variant="soft" color="accent">
                    {item.target_type}
                  </Chip>
                  <span className="font-mono text-xs text-muted">{item.target_id}</span>
                  {item.reason ? (
                    <Chip size="sm" variant="tertiary">
                      {item.reason}
                    </Chip>
                  ) : null}
                </div>
                <span className="text-xs text-muted">{formatDateTime(item.created_at)}</span>
              </div>

              {item.summary ? (
                <p className="text-sm text-foreground">{item.summary}</p>
              ) : null}

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <TextField aria-label="审核备注" className="flex-1">
                  <Input
                    variant="secondary"
                    value={notes[item.id] ?? ''}
                    onChange={(e) =>
                      setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="可选：审核备注或驳回原因"
                  />
                </TextField>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    isDisabled={busyId === item.id}
                    onPress={() => void decide(item.id, 'approve')}
                  >
                    <Check className="size-3.5" />
                    通过
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    isDisabled={busyId === item.id}
                    onPress={() => void decide(item.id, 'reject')}
                  >
                    <X className="size-3.5" />
                    驳回
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
