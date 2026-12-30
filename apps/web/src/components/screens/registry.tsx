import type { Me } from '@/lib/types';
import { Placeholder } from './placeholder';
import { AuditLog } from './audit-log';
import { Invitations } from './invitations';
import { Profile } from './profile';
import { RolesMatrix } from './roles-matrix';
import { Sessions } from './sessions';
import { Users } from './users';
import { Workspaces } from './workspaces';
import { ApiKeys, BotThreatEvents, DataExportDeletion, LoginActivity } from './admin/security';
import { DeveloperApi, IntegrationsTab, LanguageRegion, Webhooks, WorkspaceSettings } from './admin/settings';
import {
  AdminDashboard,
  FeatureFlags,
  PlansPricing,
  PlatformCredentials,
  SupportTickets,
  Tenants,
} from './admin/console';
import {
  AddChannel,
  ChannelHealth,
  ConnectedAccounts,
  PlatformLimits,
  PostingRules,
} from './publishing/channels';
import {
  ComposeMedia,
  ComposePreview,
  MasterPost,
  PlatformVersions,
  PreflightCheck,
  SchedulePublish,
} from './publishing/compose';
import { DashboardChannelHealth, Overview, QuickCreate, TodaySchedule } from './publishing/dashboard';
import { CampaignKits, StartWizard, TemplateDetail, TemplateLibrary } from './studio/library';
import { CanvasEditor, DoodleTools } from './studio/editor';
import { AiGenerate, BrandCheck, ExportResize } from './studio/check-export';
import { AllAssets, BrandAssets, FoldersTags, StockAiImages, Trash, UsageRightsExpiry } from './media/media';
import { Colours, DoDontRules, Fonts, KitTemplates, Logos, VoiceTone } from './brand/kits';
import {
  BrandComplianceCheck,
  EditTimeline,
  GenerateScenes,
  RenderExport,
  ScriptStoryboard,
  VideoWizard,
  VoiceMusicCaptions,
} from './video/video';

import {
  AbVariants,
  BoostPaidAds,
  CampaignBuilder,
  CampaignList,
  CampaignPulse,
  CampaignResults,
  ContentPlan,
} from './engage/campaigns';
import { BestTimes, HolidaysEvents, MonthWeekDay, QueueTimeSlots, RecurringPosts } from './engage/calendar';
import { AuditTrail, ClientReviewLinks, CommentsVersions, MyApprovals, Workflows } from './engage/approvals';
import {
  AllMessages,
  AssignmentsSla,
  CommentsInbox,
  DirectMessages,
  MentionsInbox,
  SavedReplies,
  WhatsAppInbox,
} from './engage/inbox';
import {
  AnalyticsOverview,
  Audience,
  ByCampaign,
  ByPlatform,
  Competitors,
  PostPerformance,
  ReportBuilder,
} from './engage/analytics';
import { Channels, DeliveryLog, NotificationCenter, Rules } from './engage/notifications';
import {
  ClientAccounts,
  ClientReports,
  ContractsBilling,
  InternalWork,
  PortfolioOverview,
  TimeAdSpend,
} from './engage/clients';
import {
  Credits,
  InvoicesReceipts,
  PaymentHistory,
  PaymentMethods,
  PlanUsage,
  SandboxCheckout,
} from './growth/billing';
import {
  ContactLists,
  EngagementHeatmap,
  GeoTargetedCampaigns,
  LocationTagging,
  StoreBranchLocator,
} from './growth/geo';
import {
  Copywriter,
  HashtagCaptionOptimizer,
  ImageGenerator,
  PromptLibrary,
  ProviderKeysUsage,
  Translator,
  VoiceOver,
} from './growth/ai';
import {
  AiSearchVisibility,
  KeywordResearch,
  LocalSeo,
  RankTracking,
  RecommendationsTasks,
  SeoOverview,
  SeoReports,
  SiteAudit,
  SocialSearchOptimizer,
} from './growth/seo';

/** Screens wired so far (3.1 team and security, 3.2 publishing core, 3.3 creative, 3.4 plan, engage and measure, 3.5 money, messaging, AI and SEO, 3.6 security, settings and Super Admin); every other tab shows its build sub-phase. */
const SCREENS: Record<string, (p: { me: Me }) => React.ReactNode> = {
  'team/users': Users,
  'billing/plan-usage': PlanUsage,
  'billing/payment-methods': PaymentMethods,
  'billing/invoices-receipts': InvoicesReceipts,
  'billing/credits': Credits,
  'billing/payment-history': PaymentHistory,
  'billing/sandbox-checkout': SandboxCheckout,
  'geo/location-tagging': LocationTagging,
  'geo/store-branch-locator': StoreBranchLocator,
  'geo/geo-targeted-campaigns': GeoTargetedCampaigns,
  'geo/engagement-heatmap': EngagementHeatmap,
  'geo/contact-lists': ContactLists,
  'ai/copywriter': Copywriter,
  'ai/image-generator': ImageGenerator,
  'ai/voice-over': VoiceOver,
  'ai/hashtag-caption-optimizer': HashtagCaptionOptimizer,
  'ai/translator': Translator,
  'ai/provider-keys-usage': ProviderKeysUsage,
  'ai/prompt-library': PromptLibrary,
  'seo/seo-overview': SeoOverview,
  'seo/site-audit': SiteAudit,
  'seo/keyword-research': KeywordResearch,
  'seo/social-search-optimizer': SocialSearchOptimizer,
  'seo/rank-tracking': RankTracking,
  'seo/local-seo': LocalSeo,
  'seo/ai-search-visibility': AiSearchVisibility,
  'seo/recommendations-tasks': RecommendationsTasks,
  'seo/seo-reports': SeoReports,
  'team/roles-permissions': RolesMatrix,
  'team/workspaces': Workspaces,
  'team/invitations': Invitations,
  'team/sessions-devices': Sessions,
  'security/audit-log': AuditLog,
  'settings/profile': Profile,
  'security/login-activity': LoginActivity,
  'security/bot-threat-events': BotThreatEvents,
  'security/api-keys': ApiKeys,
  'security/data-export-deletion': DataExportDeletion,
  'settings/workspace': WorkspaceSettings,
  'settings/language-region': LanguageRegion,
  'settings/integrations': IntegrationsTab,
  'settings/webhooks': Webhooks,
  'settings/developer-api': DeveloperApi,
  'admin/dashboard': AdminDashboard,
  'admin/tenants': Tenants,
  'admin/plans-pricing': PlansPricing,
  'admin/platform-app-credentials': PlatformCredentials,
  'admin/feature-flags': FeatureFlags,
  'admin/support-tickets': SupportTickets,
  'dashboard/overview': Overview,
  'dashboard/today-s-schedule': TodaySchedule,
  'dashboard/channel-health': DashboardChannelHealth,
  'dashboard/quick-create': QuickCreate,
  'compose/master-post': MasterPost,
  'compose/per-platform-versions': PlatformVersions,
  'compose/media': ComposeMedia,
  'compose/preflight-check': PreflightCheck,
  'compose/preview': ComposePreview,
  'compose/schedule-publish': SchedulePublish,
  'channels/connected-accounts': ConnectedAccounts,
  'channels/add-channel': AddChannel,
  'channels/channel-health': ChannelHealth,
  'channels/platform-limits': PlatformLimits,
  'channels/posting-rules': PostingRules,
  'studio/start-wizard': StartWizard,
  'studio/template-library': TemplateLibrary,
  'studio/template-detail': TemplateDetail,
  'studio/campaign-kits': CampaignKits,
  'studio/canvas-editor': CanvasEditor,
  'studio/doodle-tools': DoodleTools,
  'studio/ai-generate': AiGenerate,
  'studio/brand-check': BrandCheck,
  'studio/export-resize': ExportResize,
  'media/all-assets': AllAssets,
  'media/folders-tags': FoldersTags,
  'media/brand-assets': BrandAssets,
  'media/stock-ai-images': StockAiImages,
  'media/usage-rights-expiry': UsageRightsExpiry,
  'media/trash': Trash,
  'brand/logos': Logos,
  'brand/colours': Colours,
  'brand/fonts': Fonts,
  'brand/voice-tone': VoiceTone,
  'brand/do-don-t-rules': DoDontRules,
  'brand/templates': KitTemplates,
  'video/video-wizard': VideoWizard,
  'video/script-storyboard': ScriptStoryboard,
  'video/generate-scenes': GenerateScenes,
  'video/edit-timeline': EditTimeline,
  'video/voice-music-captions': VoiceMusicCaptions,
  'video/brand-compliance-check': BrandComplianceCheck,
  'video/render-export': RenderExport,
  'dashboard/campaign-pulse': CampaignPulse,
  'campaigns/campaign-list': CampaignList,
  'campaigns/campaign-builder': CampaignBuilder,
  'campaigns/content-plan': ContentPlan,
  'campaigns/a-b-variants': AbVariants,
  'campaigns/boost-paid-ads': BoostPaidAds,
  'campaigns/results': CampaignResults,
  'calendar/month-week-day': MonthWeekDay,
  'calendar/queue-time-slots': QueueTimeSlots,
  'calendar/best-time-suggestions': BestTimes,
  'calendar/holidays-events': HolidaysEvents,
  'calendar/recurring-posts': RecurringPosts,
  'approvals/my-approvals': MyApprovals,
  'approvals/workflows': Workflows,
  'approvals/client-review-links': ClientReviewLinks,
  'approvals/comments-versions': CommentsVersions,
  'approvals/audit-trail': AuditTrail,
  'inbox/all-messages': AllMessages,
  'inbox/comments': CommentsInbox,
  'inbox/direct-messages': DirectMessages,
  'inbox/whatsapp': WhatsAppInbox,
  'inbox/mentions': MentionsInbox,
  'inbox/saved-replies': SavedReplies,
  'inbox/assignments-sla': AssignmentsSla,
  'analytics/overview': AnalyticsOverview,
  'analytics/by-platform': ByPlatform,
  'analytics/by-campaign': ByCampaign,
  'analytics/post-performance': PostPerformance,
  'analytics/audience': Audience,
  'analytics/competitors': Competitors,
  'analytics/report-builder-scheduled-reports': ReportBuilder,
  'notifications/notification-center': NotificationCenter,
  'notifications/channels': Channels,
  'notifications/rules': Rules,
  'notifications/delivery-log': DeliveryLog,
  'clients/portfolio-overview': PortfolioOverview,
  'clients/internal-work': InternalWork,
  'clients/client-accounts': ClientAccounts,
  'clients/contracts-billing': ContractsBilling,
  'clients/time-ad-spend': TimeAdSpend,
  'clients/client-reports': ClientReports,
};

export function ScreenFor({ module, tab, me }: { module: string; tab: string; me: Me }) {
  const S = SCREENS[`${module}/${tab}`];
  return S ? <S me={me} /> : <Placeholder module={module} tab={tab} />;
}

export const WIRED_SCREENS = Object.keys(SCREENS);
