import { CONTACT, getSiteBranding, LEGAL_VERSION } from '@ycomm/config';

export const dynamic = 'force-dynamic';

export default function PrivacyLegalPage() {
  const site = getSiteBranding();

  return (
    <article className="mx-auto max-w-3xl">
      <header className="border-b border-separator pb-5">
        <p className="text-xs font-medium text-accent">协议版本 {LEGAL_VERSION}</p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">《晏阳隐私政策》</h1>
        <p className="mt-2 text-sm text-muted">
          说明 {site.name} 如何收集、使用、保护与删除你的个人信息。
        </p>
      </header>

      <div className="prose-ycomm mt-6">
        <h3>一、我们收集的信息</h3>
        <ul>
          <li>账号基础信息：用户名、电子邮箱、加密后的密码哈希、昵称、头像、简介与个人主页内容。</li>
          <li>合规与安全信息：出生日期（用于未成年人保护判断）、监护人邮箱（如未满 14 周岁）、设备指纹摘要、登录会话与 IP 审计记录。</li>
          <li>偏好与互动数据：主题配色与明暗模式、关注关系、隐私可见度设置、站内通知及发帖点赞记录。</li>
        </ul>

        <h3>二、信息使用目的</h3>
        <p>
          所收集信息仅用于提供账号认证、新设备风险确认、论坛与下载区权限判定、实时通知推送、违规治理与法律要求的审计留证，不用于向第三方出售或未经授权的商业营销。
        </p>

        <h3>三、你的控制权与账号注销</h3>
        <p>
          你可以在“个人控制台”随时调整个人主页、关注列表、粉丝列表的可见度以及是否允许被他人搜索。
          若申请注销账号，须通过邮箱确认并进入 3 天冷静期；冷静期内重新登录可取消注销，期满后将转为永久注销并释放相关凭据。
        </p>

        <h3>四、联系隐私保护负责人</h3>
        <p>
          如需查询、更正、删除个人信息或反馈隐私问题，请联系{' '}
          <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>，我们将在{' '}
          {CONTACT.responseWorkdays} 个工作日内处理并回复。
        </p>
      </div>
    </article>
  );
}
