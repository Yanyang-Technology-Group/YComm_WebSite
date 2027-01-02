export type UserRole = 'member' | 'admin' | 'owner';
export type ThemeColour = 'azure' | 'red' | 'pink' | 'mint' | 'orange' | 'slate' | 'none';
export type ThemeMode = 'auto' | 'dark' | 'light';
export type SocialVisibility = 'public' | 'mutual' | 'private';

export interface LegalDocMeta {
  href: string;
  label: string;
  mirror: string;
}

export interface CaptchaPublicConfig {
  endpoint: string;
  widgetApi: string;
  script: string;
}

export interface PublicSiteConfig {
  name: string;
  tagline: string;
  description: string;
  icp: string;
  sourceUrl: string;
  mirrorUrl: string;
  giteaUrl: string;
  legalVersion: string;
  legalDocs: readonly LegalDocMeta[];
  contact: {
    email: string;
    qq: readonly string[];
    responseWorkdays: number;
  };
  siteNotice: {
    text: string;
    href: string;
  };
  oauthProviders: string[];
  captcha: CaptchaPublicConfig | null;
  appVersion: string;
}

export interface BadgeItem {
  id: string;
  name: string;
  colorFrom: string;
  colorTo: string;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  level: number;
  state: string;
  avatarPath: string | null;
  bio: string;
  hasPassword: boolean;
  createdAt: string;
  themeColour?: ThemeColour | null;
  themeMode?: ThemeMode | null;
}

export interface AuthMeResponse {
  user: PublicUser;
  email: string;
  needsEmailVerification: boolean;
  needsBirthDate: boolean;
  birthDateDueAt: string | null;
  pendingDevice: boolean;
  verificationGraceEndsAt: string | null;
  verificationReminderHours: number;
}

export interface ProfileDetail extends PublicUser {
  email: string;
  inviteBound: boolean;
  inviteCode: string | null;
  oauthProviders: string[];
  homepageMd: string;
  followingVisibility: SocialVisibility;
  followersVisibility: SocialVisibility;
  homepageVisibility: SocialVisibility;
  mutedUntil: string | null;
  muteReason: string | null;
  bannedUntil: string | null;
  banReason: string | null;
  searchable: boolean;
}

export interface AccessPolicy {
  visibility: 'public' | 'login' | 'invite' | 'admin';
  minLevel?: number;
  allowRoles?: UserRole[];
}

export interface BoardItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  parent_id: string | null;
  sort_order: number;
  posting_policy: 'all' | 'staff';
  topic_count: number;
  post_count: number;
  archived_at: string | null;
  policy: AccessPolicy;
}

export interface TopicPostPreview {
  topicId: string;
  contentExcerpt: string;
  authorUsername: string | null;
  authorDisplayName: string | null;
  authorAvatarPath: string | null;
  likeCount: number;
  createdAt: string | null;
}

export interface TopicPreview {
  firstPost: TopicPostPreview | null;
  topReplies: TopicPostPreview[];
}

export interface TopicItem {
  id: string;
  board_id: string;
  author_id: string | null;
  title: string;
  slug: string;
  is_pinned: boolean;
  is_locked: boolean;
  status: string;
  scheduled_at: string | null;
  reply_count: number;
  view_count: number;
  last_post_at: string | null;
  last_post_author_id: string | null;
  created_at: string;
  updated_at: string;
  authorUsername?: string | null;
  authorDisplayName?: string | null;
  authorLevel?: number | null;
  preview?: TopicPreview;
}

export interface PostItem {
  id: string;
  topic_id: string;
  author_id: string | null;
  position: number;
  content_md: string;
  status: string;
  reply_to_post_id: string | null;
  likeCount?: number;
  edited_at?: string | null;
  created_at: string;
  updated_at?: string;
  authorUsername: string | null;
  authorDisplayName: string | null;
  authorAvatarPath: string | null;
  authorRole?: UserRole | null;
  authorLevel?: number | null;
  authorBadges?: BadgeItem[];
}

export interface DownloadCategoryItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  policy?: AccessPolicy;
}

export interface DownloadCardItem {
  id: string;
  parentId: string | null;
  title: string;
  subtitle: string;
  subtitleUrl: string | null;
  kind: 'directory' | 'redirect' | 'card' | string;
  redirectUrl: string | null;
  redirectProxy: boolean;
  oneTimeLinkEnabled: boolean;
  visibility: string;
  w: number;
  h: number;
  position: number;
  createdAt: string;
  status?: string;
}

export interface DownloadResourceListItem {
  id: string;
  category_id: string;
  author_id: string;
  title: string;
  slug: string;
  summary: string;
  description_md: string;
  cover_path: string | null;
  version_label: string | null;
  source_type: 'external' | 'local' | string;
  status: string;
  download_count: number;
  view_count: number;
  published_at: string | null;
  created_at: string;
  policy: AccessPolicy;
}

export interface DownloadResourceDetail {
  id: string;
  categoryId: string;
  authorId: string;
  title: string;
  summary: string;
  descriptionMd: string;
  versionLabel: string | null;
  sourceType: 'external' | 'local' | string;
  status: string;
  downloadCount: number;
  viewCount: number;
  publishedAt: string | null;
  createdAt: string;
}

export interface NotificationActorSummary {
  id: string | null;
  username: string | null;
  displayName: string | null;
}

export interface NotificationGroupItem {
  key: string;
  kind: string;
  title: string;
  body: string;
  linkUrl: string | null;
  isAdmin: boolean;
  count: number;
  unreadCount: number;
  latestAt: string;
  actors: NotificationActorSummary[];
  sampleCreatedAt: string;
}

export interface NotificationPreferences {
  views: boolean;
  comments: boolean;
  likes: boolean;
  shares: boolean;
  official: boolean;
}

export interface SearchForumGroup {
  boardId: string;
  boardSlug: string;
  boardName: string;
  topics: Array<{
    id: string;
    title: string;
    authorUsername: string | null;
    authorDisplayName: string | null;
    createdAt: string;
    rank: number;
  }>;
}

export interface SearchUserItem {
  id: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  role: string;
  level: number;
  bio: string;
  rank: number;
}

export interface SearchDownloadItem {
  id: string;
  title: string;
  subtitle: string;
  rank: number;
}

export interface SearchResults {
  forum: SearchForumGroup[];
  users: SearchUserItem[];
  downloads: SearchDownloadItem[];
}

export interface UserProfileView {
  id: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  bio: string;
  homepageMd: string;
  role: UserRole;
  level: number;
  state: string;
  createdAt: string;
  postCount: number;
  likeReceivedCount: number;
  followerCount: number;
  followingCount: number;
  viewerFollowsTarget: boolean;
  targetFollowsViewer: boolean;
  followingVisibility: SocialVisibility;
  followersVisibility: SocialVisibility;
  homepageVisibility: SocialVisibility;
  followingListVisible: boolean;
  followersListVisible: boolean;
  homepageVisible: boolean;
  badges: BadgeItem[];
  isSelf: boolean;
}

export interface FollowedUserItem {
  id: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  role: UserRole;
  level: number;
  bio: string;
  followsViewer: boolean;
}

export interface ActiveSessionItem {
  id: string;
  ip: string | null;
  userAgent: string | null;
  deviceLabel: string;
  isCurrent: boolean;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

export interface TrustedDeviceItem {
  id: string;
  deviceHash: string;
  deviceLabel: string;
  createdAt: string;
  lastUsedAt: string;
}

export interface ModerationQueueItem {
  id: string;
  target_type: string;
  target_id: string;
  reason: string | null;
  status: string;
  created_at: string;
  summary?: string;
}

export interface AdminUserItem {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  level: number;
  state: string;
  avatarPath: string | null;
  bio: string;
  hasPassword: boolean;
  createdAt: string;
  email: string;
  postCount: number;
  likeReceivedCount: number;
  mutedUntil: string | null;
  bannedUntil: string | null;
  muteReason: string | null;
  banReason: string | null;
  githubUsername: string | null;
  googleLinked: boolean;
  microsoftLinked: boolean;
  lastLoginAt: string | null;
  inviteCodeUsed: string | null;
  birthDate?: string | null;
}

export interface AdminBoardItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  parentId: string | null;
  sortOrder: number;
  visibility: 'public' | 'login' | 'invite' | 'admin';
  minLevel?: number;
  requireInvite?: boolean;
  postingPolicy: 'all' | 'staff';
  archivedAt: string | null;
  createdAt: string;
}

export interface AdminCardItem {
  id: string;
  parentId: string | null;
  title: string;
  subtitle: string;
  subtitleUrl: string | null;
  kind: 'container' | 'redirect' | 'resources';
  redirectUrl: string | null;
  redirectProxy: boolean;
  oneTimeLinkEnabled: boolean;
  w: number;
  h: number;
  visibility: 'public' | 'login' | 'invite' | 'staff';
  position: number;
  status: string;
  createdAt: string;
  pendingEdit?: Record<string, unknown> | null;
}

export interface AdminResourceItem {
  id: string;
  categoryId: string;
  authorId: string;
  title: string;
  versionLabel: string | null;
  sourceType: string;
  status: string;
  downloadCount: number;
  createdAt: string;
}

export interface AdminInviteItem {
  id: string;
  name: string | null;
  code: string;
  createdByUsername: string | null;
  usedCount: number;
  maxUses: number | null;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

export interface AdminInviteUseItem {
  userId: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  role: UserRole;
  state: string;
  usedAt: string | null;
}

export interface AdminApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  readOnly: boolean;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface CreatedApiKeyItem extends AdminApiKeyItem {
  key: string;
}

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  actorUsername: string | null;
  actorDisplayName: string | null;
  actorIp: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  meta: Record<string, unknown>;
  createdAt: string;
}

export type MailProviderType = 'environment' | 'smtp' | 'resend';
export type SmtpSecurityType = 'tls' | 'starttls' | 'plain';
export type MailBackgroundType = 'community' | 'city';

export interface MailConfigView {
  provider: MailProviderType;
  effectiveProvider: 'smtp' | 'resend' | 'console';
  fromAddress: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecurity: SmtpSecurityType;
  smtpUser: string;
  hasSecret: boolean;
  configured: boolean;
}

export interface MailTemplateItem {
  id: string;
  name: string;
  subject: string;
  subtitle: string;
  background: MailBackgroundType;
  bodyHtml: string;
}

export interface MailCampaignItem {
  id: string;
  subject: string;
  subtitle: string;
  background: MailBackgroundType;
  bodyHtml: string;
  recipients: string[];
  status: string;
  createdBy: string;
  creatorUsername: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  delivery: {
    total: number;
    sent: number;
    failed: number;
    queued: number;
  };
}
