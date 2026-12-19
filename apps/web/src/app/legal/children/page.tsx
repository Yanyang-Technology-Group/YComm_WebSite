import { CONTACT, getSiteBranding, LEGAL_DOCS, LEGAL_VERSION } from '@ycomm/config';
import { ExternalLink } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default function ChildrenLegalPage() {
  const site = getSiteBranding();
  const doc = LEGAL_DOCS.find((item) => item.href === '/legal/children');

  return (
    <article className="mx-auto max-w-3xl">
      <header className="border-b border-separator pb-5">
        <p className="text-xs font-medium text-accent">协议版本 {LEGAL_VERSION}</p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">
          《儿童个人信息保护规则》
        </h1>
        <p className="mt-2 text-sm text-muted">
          针对未满 14 周岁用户在 {site.name} 的个人信息保护与监护人同意机制说明。
        </p>
        {doc?.mirror ? (
          <a
            href={doc.mirror}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
          >
            查看外部归档文档
            <ExternalLink className="size-3.5" />
          </a>
        ) : null}
      </header>

      <div className="prose-ycomm mt-6">
        <h3>一、适用范围</h3>
        <p>
          本规则适用于未满 14 周岁的未成年人（儿童）在使用 {site.name} 过程中的个人信息处理活动。
          账号注册后需在出生日期登记页面填写出生日期，以便平台履行儿童个人信息保护义务。
        </p>

        <h3>二、监护人知情与同意</h3>
        <p>
          若登记出生日期判定未满 14 周岁，系统将要求提供与本人账号邮箱不同的监护人邮箱，并发送监护人确认邮件。
          在监护人通过确认链接表达同意前，相关账号功能将受到必要限制。
        </p>

        <h3>三、最小必要原则与安全保障</h3>
        <p>
          平台仅在提供社区基础服务所必需的最小范围内处理儿童个人信息，不进行商业画像，并严格限制后台查看出生日期等敏感字段的管理权限。
        </p>

        <h3>四、监护人权利与联系方式</h3>
        <p>
          监护人可随时通过邮箱 <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a> 或客服 QQ（
          {CONTACT.qq.join(' / ')}）申请查阅、更正、撤回同意或删除儿童个人信息。
          我们将在核验身份后 {CONTACT.responseWorkdays} 个工作日内完成响应。
        </p>
      </div>
    </article>
  );
}
