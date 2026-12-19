'use client';

import { useEffect, useState } from 'react';
import { Button, Chip, Pagination, Spinner, Table, toast } from '@heroui/react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import { formatDateTime } from '../../lib/format';
import type { AuditLogItem } from '../../lib/types';

const PAGE_SIZE = 30;
const PREFIXES = [
  { id: '', label: '全部' },
  { id: 'admin.', label: 'admin.*' },
  { id: 'auth.', label: 'auth.*' },
  { id: 'moderation.', label: 'moderation.*' },
  { id: 'user.', label: 'user.*' },
  { id: 'forum.', label: 'forum.*' },
];

export function AuditLogsPanel() {
  const [prefix, setPrefix] = useState('');
  const [entries, setEntries] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = async (nextPrefix = prefix, nextOffset = offset) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        offset: String(nextOffset),
        limit: String(PAGE_SIZE),
      });
      if (nextPrefix) params.set('action', nextPrefix);
      const res = await apiFetch<{ entries: AuditLogItem[]; total: number }>(
        `/api/admin/audit?${params.toString()}`,
      );
      setEntries(res.entries ?? []);
      setTotal(res.total ?? 0);
      setOffset(nextOffset);
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load('', 0);
  }, []);

  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-separator pb-3">
        <div>
          <h2 className="text-base font-semibold">审计日志</h2>
          <p className="text-xs text-muted">共 {total} 条只增不改记录。</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {PREFIXES.map((item) => (
            <Button
              key={item.id || 'all'}
              size="sm"
              variant={prefix === item.id ? 'secondary' : 'ghost'}
              onPress={() => {
                setPrefix(item.id);
                void load(item.id, 0);
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Spinner size="sm" />
        </div>
      ) : (
        <Table variant="secondary">
          <Table.ScrollContainer>
            <Table.Content aria-label="审计日志">
              <Table.Header>
                <Table.Column isRowHeader>动作</Table.Column>
                <Table.Column>操作者</Table.Column>
                <Table.Column>目标</Table.Column>
                <Table.Column>详情</Table.Column>
                <Table.Column>时间</Table.Column>
              </Table.Header>
              <Table.Body>
                {entries.map((entry) => (
                  <Table.Row key={entry.id}>
                    <Table.Cell>
                      <Chip size="sm" variant="soft" color="accent" className="font-mono">
                        {entry.action}
                      </Chip>
                    </Table.Cell>
                    <Table.Cell className="text-xs">
                      <span className="font-medium">
                        {entry.actorDisplayName || entry.actorUsername || '系统'}
                      </span>
                      {entry.actorIp ? (
                        <span className="block text-muted font-mono">{entry.actorIp}</span>
                      ) : null}
                    </Table.Cell>
                    <Table.Cell className="text-xs text-muted font-mono">
                      {entry.targetType || '—'}
                      {entry.targetId ? `:${entry.targetId.slice(0, 8)}` : ''}
                    </Table.Cell>
                    <Table.Cell className="max-w-xs truncate text-xs text-muted font-mono">
                      {Object.keys(entry.meta ?? {}).length > 0 ? JSON.stringify(entry.meta) : '—'}
                    </Table.Cell>
                    <Table.Cell className="text-xs text-muted whitespace-nowrap">
                      {formatDateTime(entry.createdAt)}
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>
      )}

      {totalPages > 1 ? (
        <div className="flex justify-center">
          <Pagination size="sm">
            <Pagination.Summary>第 {page} / {totalPages} 页</Pagination.Summary>
            <Pagination.Content>
              <Pagination.Item>
                <Pagination.Previous
                  isDisabled={page <= 1}
                  onPress={() => void load(prefix, Math.max(0, (page - 2) * PAGE_SIZE))}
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
                  isDisabled={page >= totalPages}
                  onPress={() => void load(prefix, page * PAGE_SIZE)}
                >
                  <span>下一页</span>
                  <Pagination.NextIcon />
                </Pagination.Next>
              </Pagination.Item>
            </Pagination.Content>
          </Pagination>
        </div>
      ) : null}
    </div>
  );
}
