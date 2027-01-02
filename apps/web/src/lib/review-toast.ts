import { ToastQueue } from '@heroui/react';

export const reviewToastQueue = new ToastQueue({ maxVisibleToasts: 2 });

export function notifyReviewSubmitted() {
  reviewToastQueue.add({ title: '已提交，请等待站长审核通过', variant: 'success' }, { timeout: 4500 });
}
