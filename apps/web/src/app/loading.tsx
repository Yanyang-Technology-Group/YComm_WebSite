import { Spinner } from '@heroui/react';

export default function Loading() {
  return (
    <div role="status" className="flex min-h-24 items-center justify-center gap-2 text-sm text-muted">
      <Spinner size="sm" />
      正在加载…
    </div>
  );
}
