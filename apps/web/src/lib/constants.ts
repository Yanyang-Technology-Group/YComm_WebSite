import type { SocialVisibility, ThemeColour, ThemeMode, UserRole } from './types';

export interface ThemeColourMeta {
  id: ThemeColour;
  label: string;
  swatch: string;
}

export const THEME_COLOURS: readonly ThemeColourMeta[] = [
  { id: 'azure', label: '晏阳蓝', swatch: '#2b7fff' },
  { id: 'red', label: '朱砂红', swatch: '#e5484d' },
  { id: 'pink', label: '山茶粉', swatch: '#e93d82' },
  { id: 'mint', label: '薄荷青', swatch: '#12a594' },
  { id: 'orange', label: '琥珀橙', swatch: '#f76b15' },
  { id: 'slate', label: '雾岩灰', swatch: '#64748b' },
  { id: 'none', label: '素黑', swatch: '#27272a' },
] as const;

export const THEME_MODES: ReadonlyArray<{ id: ThemeMode; label: string }> = [
  { id: 'auto', label: '跟随系统' },
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
] as const;

export const ROLE_META: Record<UserRole, { label: string; color: 'warning' | 'accent' | 'default' }> = {
  owner: { label: '站长', color: 'warning' },
  admin: { label: '管理员', color: 'accent' },
  member: { label: '成员', color: 'default' },
};

export const LEVEL_NAMES: Record<number, string> = {
  0: '新成员',
  1: '正式成员',
  2: '活跃成员',
  3: '资深成员',
  4: '元老',
};

export const VISIBILITY_LABELS: Record<string, string> = {
  public: '公开',
  login: '需登录',
  invite: '需注册码',
  admin: '仅管理员',
};

export const SOCIAL_VISIBILITY_OPTIONS: ReadonlyArray<{ id: SocialVisibility; label: string }> = [
  { id: 'public', label: '公开' },
  { id: 'mutual', label: '互关可见' },
  { id: 'private', label: '仅自己可见' },
] as const;

export const FEATURE_SETTING_LABELS: ReadonlyArray<{
  key: string;
  label: string;
  description: string;
  type: 'boolean' | 'string';
  defaultValue: boolean | string;
}> = [
  { key: 'forumEnabled', label: '启用论坛模块', description: '关闭后访客与成员均无法访问论坛接口', type: 'boolean', defaultValue: true },
  { key: 'downloadsEnabled', label: '启用下载区', description: '关闭后下载区入口将不可用', type: 'boolean', defaultValue: true },
  { key: 'downloadsFetchEnabled', label: '允许获取下载链接', description: '关闭后资源仍可浏览，但无法发起下载', type: 'boolean', defaultValue: true },
  { key: 'registrationOpen', label: '开放新用户注册', description: '关闭后需由管理员协助创建账号', type: 'boolean', defaultValue: true },
  { key: 'emailVerificationRequired', label: '注册需验证邮箱', description: '开启后未验证账号受限于验证提示门禁', type: 'boolean', defaultValue: true },
  { key: 'pointsEnabled', label: '显示积分字段', description: '仅用于信息展示（积分功能预留）', type: 'boolean', defaultValue: false },
  { key: 'announcement', label: '站点公告横幅', description: '留空则隐藏首页顶部公告条', type: 'string', defaultValue: '' },
];

export const OAUTH_PROVIDER_LABELS = { github: 'GitHub', google: 'Google', microsoft: 'Microsoft' } as const;
export type OAuthProvider = keyof typeof OAUTH_PROVIDER_LABELS;
export const OAUTH_PROVIDERS = Object.keys(OAUTH_PROVIDER_LABELS) as OAuthProvider[];

export const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  denied: '你已取消 第三方授权。',
  state: '授权校验已过期，请重新发起第三方登录。',
  token: '换取 第三方登录令牌失败，请稍后重试。',
  profile: '读取 第三方账号信息失败，请稍后重试。',
  email: '读取 GitHub 已验证邮箱失败，请稍后重试或使用邮箱登录。',
  internal: '站点暂时无法完成第三方登录，请稍后再试或使用邮箱登录。',
  need_login: '请先登录当前账号后再绑定 GitHub。',
  deleted: '该账号已注销，无法登录。',
  banned: '该账号已被封禁，暂时无法登录。',
  registration_required: '请先通过邮箱完成注册，再在控制台中绑定第三方账号。',
  network: '服务器暂时无法连接第三方登录服务（网络中断或超时），请重新发起登录或使用邮箱登录。',
};

export const BIND_RESULT_MESSAGES: Record<string, { status: 'success' | 'danger'; text: string }> = {
  done: { status: 'success', text: '已成功绑定第三方账号。' },
  network: { status: 'danger', text: '服务器暂时无法连接第三方登录服务，请重新发起绑定。' },
  conflict: { status: 'danger', text: '该登录来源已有其他绑定，请先解绑后重试。' },
  taken: { status: 'danger', text: '该第三方账号已被其他账号占用，无法绑定。' },
  error: { status: 'danger', text: '绑定第三方账号失败，请稍后重试。' },
};

export const ERROR_CODE_MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: '请先登录',
  LOGIN_REQUIRED: '登录后即可继续此操作',
  FORBIDDEN: '你没有权限执行此操作',
  ACCOUNT_UNVERIFIED: '请先完成邮箱验证后再继续使用社区功能',
  ACCOUNT_BANNED: '账号已被封禁',
  ACCOUNT_MUTED: '账号当前处于禁言状态',
  BIRTH_DATE_REQUIRED: '请先补填出生日期',
  DEVICE_UNVERIFIED: '当前设备尚未通过邮箱确认',
  NOT_FOUND: '请求的内容不存在',
  CONFLICT: '存在冲突，请检查后重试',
  RATE_LIMITED: '操作过于频繁，请稍后再试',
  VALIDATION_FAILED: '提交的信息不符合要求',
  DOWNLOAD_LINK_EXPIRED: '一次性下载链接已使用、已过期或已关闭',
};

export const DEFAULT_PAGE_SIZE = 20;
export const TOPIC_POST_PAGE_SIZE = 50;
