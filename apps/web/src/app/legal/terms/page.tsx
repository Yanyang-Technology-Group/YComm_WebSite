import { CONTACT, getSiteBranding, LEGAL_DOCS, LEGAL_VERSION } from '@ycomm/config';
import { ExternalLink } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default function TermsLegalPage() {
  const site = getSiteBranding();
  const doc = LEGAL_DOCS.find((item) => item.href === '/legal/terms');

  return (
    <article className="mx-auto max-w-3xl">
      <header className="border-b border-separator pb-5">
        <p className="text-xs font-medium text-accent">协议版本 {LEGAL_VERSION}</p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">
          《软件许可及服务协议》
        </h1>
        <p className="mt-2 text-sm text-muted">
          适用于 {site.name} 提供的论坛讨论、资源下载与相关社区服务。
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
        <h3>一、协议确认与账号使用</h3>
        <p>
          注册或登录 {site.name} 即表示你已阅读、理解并同意本协议及配套隐私规则。
          用户应妥善保管账号凭据、受信任设备与注册码，不得转让、出借或冒用他人身份。
        </p>

        <h3>二、社区内容与行为规范</h3>
        <p>
          在论坛发布主题、回复或上传图片、视频及下载资源时，应遵守适用法律法规，
          严禁发布违法违规、侵权盗版、恶意攻击或包含恶意软件的内容。运营方有权依据社区规范对违规内容采取删除、限流、禁言或封禁措施，并通过站内通知与审计日志记录处置情况。
        </p>

        <h3>三、下载区与第三方链接</h3>
        <p>
          下载区可能同时包含本站托管文件与第三方网盘链接。请自行核验外部资源的安全性与合法性；
          若发现失效或违规链接，可使用资源详情页的“反馈链接失效”功能提交核查。
        </p>

        <h3>四、协议修订与服务变更</h3>
        <p>
          如本协议发生实质性变更，我们将更新协议版本号（当前版本 {LEGAL_VERSION}）并通过站点公告通知。
          再次登录并勾选同意即视为接受更新后的协议内容。
        </p>

        <h3>五、联系与申诉</h3>
        <p>
          对内容处置、账号状态或协议条款有疑问时，请通过邮箱{' '}
          <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a> 或客服 QQ（
          {CONTACT.qq.join(' / ')}）联系我们，我们通常将在 {CONTACT.responseWorkdays} 个工作日内答复。
        </p>
      </div>
    </article>
  );
}
