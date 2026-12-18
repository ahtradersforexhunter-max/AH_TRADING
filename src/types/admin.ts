import type { AssetCategory, MarketInstrument } from './trading';

export type AdminRoleId =
  | 'SUPER_ADMIN'
  | 'ADMINISTRATOR'
  | 'PAYMENT_MANAGER'
  | 'USER_MANAGER'
  | 'MARKET_MANAGER'
  | 'SUPPORT_MANAGER'
  | 'READ_ONLY_ANALYST';

export type AdminPermissionKey =
  | 'overview.view'
  | 'analytics.view'
  | 'terminal.control'
  | 'lock.manage'
  | 'payments.view'
  | 'payments.verify'
  | 'payment_methods.manage'
  | 'packages.manage'
  | 'users.view'
  | 'users.manage'
  | 'users.bulk'
  | 'users.full_access'
  | 'markets.manage'
  | 'providers.manage'
  | 'tools.manage'
  | 'ai.manage'
  | 'signals.manage'
  | 'comms.manage'
  | 'settings.manage'
  | 'maintenance.manage'
  | 'security.manage'
  | 'roles.manage'
  | 'logs.view'
  | 'backup.manage'
  | 'health.view';

export interface AdminStaffRecord {
  id: string;
  name: string;
  email: string;
  role: AdminRoleId;
  permissions: AdminPermissionKey[];
  status: 'ACTIVE' | 'SUSPENDED';
  passcodeHash?: { salt: string; hash: string };
  passcodeConfigured: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export type AdminStaffSummary = Omit<AdminStaffRecord, 'passcodeHash'>;

export type SectionMode = 'ACTIVE' | 'LOCK_AH' | 'HIDDEN' | 'MAINTENANCE';

export type SectionAccessTier = 'FREE' | 'PAID' | 'VIP' | 'FULL_ACCESS';

export interface TerminalSectionPolicy {
  sectionId: string;
  label: string;
  category: 'CORE' | 'TRADING' | 'AI' | 'UTILITY' | 'SUBMODULE';
  mode: SectionMode;
  requiredTier: SectionAccessTier;
  lockMessage: string;
  priceUsd: number;
  paymentRequired: boolean;
  showPreview: boolean;
  updatedAt: string;
}

export interface PaymentMethodRecord {
  id: string;
  name: string;
  type: 'CRYPTO' | 'MOBILE_WALLET' | 'BANK' | 'CUSTOM';
  accountTitle: string;
  accountNumberOrId: string;
  networkOrBank: string;
  defaultAmountUsd: number;
  instructions: string;
  enabled: boolean;
  sortOrder: number;
  updatedAt: string;
}

export type PaymentRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface PaymentRequestRecord {
  id: string;
  traderId: string;
  displayName: string;
  userEmail?: string;
  targetType: 'FULL_APP' | 'PACKAGE' | 'SECTION';
  targetId: string;
  targetLabel: string;
  methodId: string;
  methodName: string;
  amountUsd: number;
  transactionId: string;
  senderAccount?: string;
  proofImageUrl?: string;
  notes?: string;
  status: PaymentRequestStatus;
  reviewedBy?: string;
  reviewReason?: string;
  durationDays?: number | null;
  createdAt: string;
  reviewedAt?: string;
}

export type GlobalAiAccessMode =
  | 'FREE_FOR_EVERYONE'
  | 'PAID_SUBSCRIPTION_REQUIRED'
  | 'LOCK_AI_FOR_EVERYONE';

export type UserAiAccessMode =
  | 'DEFAULT'
  | 'LIFETIME_FREE'
  | 'PAID_SUBSCRIPTION'
  | 'LOCK_AI'
  | 'TEMPORARY_FREE'
  | 'REVOKED';

export type UserAiEffectiveStatus =
  | 'FREE_FOR_ALL'
  | 'LIFETIME_FREE'
  | 'PAID_ACTIVE'
  | 'TEMPORARY_FREE'
  | 'LOCKED'
  | 'EXPIRED'
  | 'SUBSCRIPTION_REQUIRED';

export interface UserAiEntitlement {
  mode: UserAiAccessMode;
  temporaryFreeExpiresAt?: string | null;
  paidExpiresAt?: string | null;
  paidPlanId?: string | null;
  paidPlanName?: string | null;
  verifiedPaymentId?: string | null;
  freeTrialExpiresAt?: string | null;
  reason?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface UserAiEvaluationResult {
  allowed: boolean;
  effectiveStatus: UserAiEffectiveStatus;
  globalMode: GlobalAiAccessMode;
  userMode: UserAiAccessMode;
  reason: string;
  message: string;
  requiresSubscription: boolean;
  isGlobalEmergencyLock: boolean;
  isLifetimeFree: boolean;
  expiresAt?: string | null;
  planName?: string | null;
  lastAiUsageAt?: string | null;
  evaluatedAt: string;
}

export interface AiAccessControlConfig {
  globalMode: GlobalAiAccessMode;
  lockBannerMessage: string;
  subscriptionPromptMessage: string;
  allowFreeTrial: boolean;
  defaultTrialDays: number;
  updatedAt: string;
  updatedBy?: string;
}

export interface AiAccessAuditEntry {
  id: string;
  adminUserId: string;
  targetTraderId?: string | null;
  targetUid?: string | null;
  previousAccess: string;
  newAccess: string;
  action: string;
  reason: string;
  scope: 'GLOBAL' | 'INDIVIDUAL' | 'BULK' | 'PLAN' | 'PAYMENT';
  timestamp: string;
}

export interface SubscriptionPackageRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  priceUsd: number;
  durationDays: number | null; // null = lifetime
  grantsFullAccess: boolean;
  includesAi?: boolean;
  aiFeaturesIncluded?: string[];
  freeTrialDays?: number | null;
  renewalRule?: 'MANUAL_RENEWAL' | 'ONE_TIME_LIFETIME' | 'AUTO_EXPIRE';
  unlockedSections: string[];
  badgeText?: string;
  enabled: boolean;
  featured: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserAccessOverride {
  traderId: string;
  fullAppAccess: boolean;
  fullAppExpiresAt?: string | null;
  activePackageId?: string | null;
  activePackageExpiresAt?: string | null;
  suspended: boolean;
  suspendReason?: string;
  sectionOverrides: Record<string, 'UNLOCK' | 'LOCK_AH' | 'HIDDEN'>;
  aiEntitlement?: UserAiEntitlement;
  adminNote?: string;
  adminNotes?: string;
  updatedAt: string;
}

export interface DynamicInstrumentConfig {
  symbol: string;
  name: string;
  category: AssetCategory;
  decimals: number;
  contractSize: number;
  pipSize: number;
  providerLabel: string;
  logoUrl?: string;
  baseCurrency?: string;
  quoteCurrency?: string;
  exchange?: string;
  enabled: boolean;
  featured: boolean;
  accessTier: 'FREE' | 'LOCK_AH';
  spreadNote?: string;
  defaultTimeframe?: string;
  isCustom?: boolean;
  updatedAt: string;
}

export interface MarketProviderAdminConfig {
  id: string;
  name: string;
  assetScope: 'CRYPTO' | 'FOREX' | 'GOLD' | 'MACRO';
  enabled: boolean;
  priority: number;
  adminNote: string;
  requiresEnvKey?: string;
  isCustom?: boolean;
  environment?: 'practice' | 'live' | 'mainnet' | 'testnet';
  customBaseUrl?: string;
  hasApiKey?: boolean;
  apiKeyMasked?: string;
  hasApiSecret?: boolean;
  apiSecretMasked?: string;
  hasAccountId?: boolean;
  accountIdMasked?: string;
  envConfigured?: boolean;
  lastTestedAt?: string;
  lastTestStatus?: 'OK' | 'ERROR';
  lastTestMessage?: string;
  updatedAt: string;
}

export type IndicatorLineStyleType = 'solid' | 'dashed' | 'dotted';

export interface IndicatorParamSchemaItem {
  key: string;
  label: string;
  type: 'number' | 'boolean' | 'color' | 'select';
  defaultValue: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
}

export interface IndicatorStyleConfig {
  color: string;
  secondaryColor?: string;
  lineThickness: 1 | 2 | 3;
  lineStyle: IndicatorLineStyleType;
  opacity: number;
  backgroundColor: string;
  backgroundOpacity: number;
  showLabels: boolean;
  labelText: string;
  visible: boolean;
}

export interface CodeDiagnosticItem {
  source: 'ts' | 'tsx' | 'security' | 'runtime';
  file?: string;
  severity: 'error' | 'warning';
  line?: number;
  column?: number;
  message: string;
  code?: string | number;
}

export interface CustomIndicatorVersionSnapshot {
  version: number;
  savedAt: string;
  savedBy: string;
  note: string;
  tsSource: string;
  reactSource: string;
  tailwindClasses: string;
  compiledJs: string;
  compiledUiJs: string;
  paramsSchema: IndicatorParamSchemaItem[];
  defaultParams: Record<string, number | boolean | string>;
  defaultStyle: IndicatorStyleConfig;
}

export interface CustomIndicatorRecord {
  id: string;
  key: string;
  name: string;
  description: string;
  placement: 'OVERLAY' | 'PANE';
  tsSource: string;
  reactSource: string;
  tailwindClasses: string;
  compiledJs: string;
  compiledUiJs: string;
  paramsSchema: IndicatorParamSchemaItem[];
  defaultParams: Record<string, number | boolean | string>;
  defaultStyle: IndicatorStyleConfig;
  version: number;
  versionHistory: CustomIndicatorVersionSnapshot[];
  status: 'DRAFT' | 'COMPILED' | 'ERROR' | 'DISABLED';
  enabled: boolean;
  published: boolean;
  accessTier: 'FREE' | 'LOCK_AH';
  lastCompileDiagnostics: CodeDiagnosticItem[];
  securityIssues: string[];
  lastCompiledAt?: string;
  lastTestedAt?: string;
  lastTestSummary?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublishedCustomIndicatorRuntime {
  id: string;
  key: string;
  name: string;
  description: string;
  placement: 'OVERLAY' | 'PANE';
  compiledJs: string;
  compiledUiJs: string;
  tailwindClasses: string;
  paramsSchema: IndicatorParamSchemaItem[];
  defaultParams: Record<string, number | boolean | string>;
  defaultStyle: IndicatorStyleConfig;
  version: number;
  enabled?: boolean;
  accessTier: 'FREE' | 'LOCK_AH';
  lockedForUser?: boolean;
  updatedAt: string;
}

export interface BuiltInIndicatorOverride {
  id: string;
  key?: string;
  label: string;
  color?: string;
  lineThickness?: 1 | 2 | 3;
  lineStyle?: IndicatorLineStyleType;
  opacity?: number;
  defaultStyle: IndicatorStyleConfig;
  updatedAt: string;
}

export interface TradingToolStyleDefaultAdmin {
  color: string;
  thickness: 1 | 2 | 3;
  lineStyle: IndicatorLineStyleType;
  fillOpacity: number;
  extendLeft: boolean;
  extendRight: boolean;
  showLabels: boolean;
  lockedByDefault: boolean;
}

export type TradingToolCategoryAdmin =
  | 'TREND'
  | 'SHAPE'
  | 'ANNOTATION'
  | 'FIBONACCI'
  | 'CHANNEL'
  | 'POSITION'
  | 'MEASURE'
  | 'ICT_SMC'
  | 'CUSTOM';

export interface BuiltInTradingToolConfig {
  id: string;
  label: string;
  category: TradingToolCategoryAdmin;
  enabled: boolean;
  accessTier: 'FREE' | 'LOCK_AH';
  defaultStyle: TradingToolStyleDefaultAdmin;
  updatedAt: string;
}

export interface CustomToolVersionSnapshot {
  version: number;
  savedAt: string;
  savedBy: string;
  note: string;
  tsSource: string;
  reactSource: string;
  tailwindClasses: string;
  compiledJs: string;
  compiledUiJs: string;
  defaultStyle: TradingToolStyleDefaultAdmin;
}

export interface CustomTradingToolRecord {
  id: string;
  key: string;
  name: string;
  description: string;
  category: TradingToolCategoryAdmin;
  requiredPoints: 1 | 2 | 3;
  tsSource: string;
  reactSource: string;
  tailwindClasses: string;
  compiledJs: string;
  compiledUiJs: string;
  defaultStyle: TradingToolStyleDefaultAdmin;
  version: number;
  versionHistory: CustomToolVersionSnapshot[];
  status: 'DRAFT' | 'COMPILED' | 'ERROR' | 'DISABLED';
  enabled: boolean;
  published: boolean;
  accessTier: 'FREE' | 'LOCK_AH';
  lastCompileDiagnostics: CodeDiagnosticItem[];
  securityIssues: string[];
  lastCompiledAt?: string;
  lastTestedAt?: string;
  lastTestSummary?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublishedCustomToolRuntime {
  id: string;
  key: string;
  name: string;
  description: string;
  category: TradingToolCategoryAdmin;
  requiredPoints: 1 | 2 | 3;
  compiledJs: string;
  compiledUiJs: string;
  tailwindClasses: string;
  defaultStyle: TradingToolStyleDefaultAdmin;
  version: number;
  enabled?: boolean;
  accessTier: 'FREE' | 'LOCK_AH';
  lockedForUser?: boolean;
  updatedAt: string;
}

export interface CustomTimeframeDef {
  tf: string;
  label: string;
  seconds: number;
  createdAt: string;
}

export interface TradingToolsAndIndicatorsControl {
  disabledIndicators: string[];
  lockedIndicators: string[];
  disabledTools: string[];
  lockedTools: string[];
  enabledTimeframes: string[];
  customTimeframes?: CustomTimeframeDef[];
  defaultSymbol: string;
  defaultTimeframe: string;
  maxDrawingsPerChart: number;
  multiChartEnabled: boolean;
  drawingToolsEnabled: boolean;
  aiCooldownSeconds: number;
  aiDailyLimitPerUser: number;
  builtInIndicatorOverrides?: Record<string, BuiltInIndicatorOverride>;
  builtInToolConfigs?: Record<string, BuiltInTradingToolConfig>;
  updatedAt: string;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  message: string;
  severity: 'INFO' | 'GOLD' | 'WARNING' | 'CRITICAL';
  targetAudience: 'ALL' | 'FREE' | 'PAID' | 'VIP';
  placement: 'TOP_BANNER' | 'DASHBOARD' | 'MODAL';
  active: boolean;
  imageUrl?: string;
  ctaLabel?: string;
  ctaSection?: string;
  expiresAt?: string | null;
  createdAt: string;
  createdBy: string;
}

export interface AdminBroadcastNotification {
  id: string;
  title: string;
  detail: string;
  level: 'info' | 'success' | 'warning';
  targetAudience: 'ALL' | 'FREE' | 'PAID' | 'VIP';
  sentBy: string;
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  traderId: string;
  displayName: string;
  email?: string;
  subject: string;
  message: string;
  category: 'PAYMENT' | 'ACCESS' | 'TECHNICAL' | 'GENERAL';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  adminReply?: string;
  repliedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceConfig {
  enabled: boolean;
  message: string;
  allowAdminBypass: boolean;
  scheduledStartIso?: string | null;
  scheduledEndIso?: string | null;
  updatedAt: string;
  updatedBy?: string;
}

export interface PlatformBrandingSettings {
  platformName: string;
  tagline: string;
  supportEmail: string;
  supportTelegram?: string;
  supportWhatsApp?: string;
  defaultCurrency: 'USD';
  sessionTimeoutHours: number;
  requirePinOnLaunch: boolean;
  defaultLockMessage: string;
  defaultUnlockPriceUsd: number;
  updatedAt: string;
}

export interface SecurityPolicyConfig {
  blockedIps: string[];
  maxPinFailures: number;
  lockoutSeconds: number;
  requireStrongAdminPasscode: boolean;
  updatedAt: string;
}

export interface DiagnosticLogEntry {
  id: string;
  source: 'SERVER' | 'FEED' | 'AI' | 'WS' | 'PAYMENT' | 'SECURITY' | 'CLIENT';
  severity: 'INFO' | 'WARN' | 'ERROR';
  message: string;
  context?: string;
  stack?: string;
  resolved?: boolean;
  resolvedAt?: string;
  resolvedBy?: string;
  createdAt: string;
}

export interface BackupSnapshotMeta {
  id: string;
  label: string;
  createdBy: string;
  createdAt: string;
  sizeBytes: number;
  backupType?: 'FULL' | 'INCREMENTAL';
  parentBackupId?: string | null;
  bundleSha256?: string;
  mediaFilesCount?: number;
  mediaBytes?: number;
  trigger?: 'MANUAL' | 'SCHEDULED' | 'PRE_RESTORE';
  counts: {
    signals: number;
    members: number;
    payments: number;
    packages: number;
    auditLogs: number;
  };
}

export type EvaluationReason =
  | 'MAINTENANCE_MODE'
  | 'SUSPENDED'
  | 'FULL_APP_ACCESS'
  | 'USER_OVERRIDE_UNLOCK'
  | 'USER_OVERRIDE_LOCK'
  | 'USER_OVERRIDE_HIDDEN'
  | 'GROUP_UNLOCK'
  | 'GROUP_LOCK'
  | 'APPROVED_PAYMENT'
  | 'ACTIVE_PACKAGE'
  | 'VIP_ROLE_RULE'
  | 'GLOBAL_SECTION_ACTIVE'
  | 'GLOBAL_SECTION_HIDDEN'
  | 'GLOBAL_SECTION_MAINTENANCE'
  | 'GLOBAL_SECTION_LOCK_AH';

export interface UserGroupRecord {
  id: string;
  name: string;
  description: string;
  memberIds: string[];
  grantsFullAccess: boolean;
  assignedPackageId?: string | null;
  unlockedSections: string[];
  lockedSections: string[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SectionEvaluationResult {
  sectionId: string;
  allowed: boolean;
  effectiveMode: SectionMode;
  reason: EvaluationReason;
  lockMessage: string;
  priceUsd: number;
  paymentRequired: boolean;
  showPreview: boolean;
}

export type FeatureLockTarget =
  | 'profileEdit'
  | 'profileAvatar'
  | 'profileDisplayName'
  | 'tradersPost'
  | 'tradersComment'
  | 'tradersLike'
  | 'tradersImageUpload'
  | 'tradersImageDownload';

export type FeatureLockMode = 'TEMP_LOCK' | 'PERM_LOCK';

export type SectionAccessDefaultMode = 'FREE_ALL' | 'PAID_ONLY' | 'DISABLED';

export interface FeatureLockRule {
  id: string;
  traderId: string;
  feature: FeatureLockTarget;
  mode: FeatureLockMode;
  reason: string;
  expiresAt?: string | null;
  lockedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EffectiveFeatureLockStatus {
  feature: FeatureLockTarget;
  locked: boolean;
  mode?: FeatureLockMode;
  reason?: string;
  expiresAt?: string | null;
  resolvedBy: 'OWNER_LOCK' | 'USER_OVERRIDE' | 'GLOBAL_DEFAULT' | 'ALLOWED';
}

export interface EffectiveUserFeatureState {
  profileEdit: EffectiveFeatureLockStatus;
  profileAvatar: EffectiveFeatureLockStatus;
  profileDisplayName: EffectiveFeatureLockStatus;
  tradersPost: EffectiveFeatureLockStatus;
  tradersComment: EffectiveFeatureLockStatus;
  tradersLike: EffectiveFeatureLockStatus;
  tradersImageUpload: EffectiveFeatureLockStatus;
  tradersImageDownload: EffectiveFeatureLockStatus;
}

export interface RuntimeTerminalAccessPolicy {
  maintenance: MaintenanceConfig;
  branding: PlatformBrandingSettings;
  suspended: boolean;
  suspendReason?: string;
  fullAppAccess: boolean;
  fullAppExpiresAt?: string | null;
  activePackageId?: string | null;
  sections: Record<string, SectionEvaluationResult>;
  paymentMethods: PaymentMethodRecord[];
  packages: SubscriptionPackageRecord[];
  announcements: AnnouncementRecord[];
  toolsAndIndicators: TradingToolsAndIndicatorsControl;
  publishedCustomIndicators?: PublishedCustomIndicatorRuntime[];
  publishedCustomTools?: PublishedCustomToolRuntime[];
  instruments: Array<MarketInstrument & { accessTier: 'FREE' | 'LOCK_AH'; featured: boolean; enabled: boolean }>;
  officialProfile?: import('./trading').OfficialAdminProfile;
  featurePermissions?: EffectiveUserFeatureState;
  activeFeatureLocks?: FeatureLockRule[];
  aiAccess?: UserAiEvaluationResult;
  aiAccessConfig?: AiAccessControlConfig;
  serverTimeMs: number;
}

export interface AdminUserSummary {
  traderId: string;
  ahUid: string;
  displayName: string;
  email?: string;
  firebaseUid?: string;
  avatarUrl?: string;
  bio?: string;
  vipMember: import('./trading').VipMember | null;
  override: UserAccessOverride | null;
  activeFeatureLocksCount?: number;
  activePackageName: string | null;
  aiAccess?: UserAiEvaluationResult;
  groupNames?: string[];
  pendingPaymentsCount: number;
  approvedPaymentsTotalUsd: number;
  createdAt: string;
  lastLoginAt: string;
  hasActiveSession: boolean;
}

export interface AdminUserInspectionPayload {
  profile: import('./trading').UserProfileData;
  override: UserAccessOverride | null;
  featureLocks: FeatureLockRule[];
  effectiveFeatures: EffectiveUserFeatureState;
  aiAccess?: UserAiEvaluationResult;
  aiAccessConfig?: AiAccessControlConfig;
  sectionPermissions: Record<string, SectionEvaluationResult>;
  posts: import('./trading').TradersPost[];
  uploadedImages: import('./trading').TradersMediaRecord[];
  likes: Array<{
    postId: string;
    postAuthorUid: string;
    postAuthorName: string;
    postSnippet: string;
    postCreatedAt: string;
  }>;
  comments: Array<
    import('./trading').TradersPostComment & {
      postSnippet: string;
      postAuthorName: string;
    }
  >;
  safeActivity: {
    ahUid: string;
    traderId: string;
    accountKeyMasked: string;
    firebaseLinked: boolean;
    hasActiveSession: boolean;
    createdAt: string;
    lastLoginAt: string;
    postsCount: number;
    uploadedImagesCount: number;
    likesCount: number;
    commentsCount: number;
    pendingPaymentsCount: number;
    approvedPaymentsTotalUsd: number;
    recentAuditEvents: import('./trading').AuditLogEntry[];
  };
}

export interface MeetingAdminConfigPublic {
  enabled: boolean;
  title: string;
  accessMode: 'FREE_ALL' | 'PAID_ONLY' | 'SELECTED_USERS' | 'LOCKED_DISABLED';
  securityMode: 'ALL_USERS' | 'STAFF_ONLY' | 'ROOM_PASSWORD';
  selectedAllowUids: string[];
  uidOverrides: Record<string, 'ALLOW' | 'LOCK'>;
  staffPasswordConfigured: boolean;
  roomPasswordConfigured: boolean;
  updatedAt: string;
  updatedBy?: string;
}

