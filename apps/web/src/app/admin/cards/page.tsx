import type { Metadata } from 'next';
import { CardsPanel } from '../../../components/card-editor';

export const metadata: Metadata = { title: '下载区卡片' };
export const dynamic = 'force-dynamic';

/** 下载区卡片门户：无限套娃（父子卡片）+ 可见度 + 拖拽尺寸。 */
export default function AdminCardsPage() {
  return (
    <div style={{ maxWidth: 1200, width: '100%' }}>
      <h1>下载区卡片</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        在左侧选择卡片，右侧编辑内容、层级与下载设置；下方预览可拖动调整尺寸。
      </p>
      <CardsPanel />
    </div>
  );
}
