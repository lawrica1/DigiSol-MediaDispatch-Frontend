/* Generated from design pack v1.0 modules.py (22 modules, 132 child tabs) plus the Super Admin dashboard, minus System Health (132). Do not edit by hand: run scripts/gen-modules.py. */
import type { Permission } from './rbac.js';

export interface ModuleTab { readonly slug: string; readonly label: string }
export interface ModuleDef {
  readonly id: string;
  readonly n: number;
  readonly name: string;
  readonly group: string;
  readonly permission: Permission;
  readonly tabs: readonly ModuleTab[];
  readonly purpose: string;
  readonly rules: readonly string[];
}

export const MODULES: readonly ModuleDef[] = [
  {
    "id": "dashboard",
    "n": 1,
    "name": "Dashboard",
    "group": "Workspace",
    "permission": "workspace:view",
    "tabs": [
      {
        "slug": "overview",
        "label": "Overview"
      },
      {
        "slug": "today-s-schedule",
        "label": "Today's Schedule"
      },
      {
        "slug": "channel-health",
        "label": "Channel Health"
      },
      {
        "slug": "campaign-pulse",
        "label": "Campaign Pulse"
      },
      {
        "slug": "quick-create",
        "label": "Quick Create"
      }
    ],
    "purpose": "One screen that shows what is going out today, what failed, which channels need attention and how campaigns are doing.",
    "rules": [
      "A coloured badge shows whether you are in internal DigiSol work (navy) or client work (amber)",
      "Widgets respect role: Analysts see read-only metrics; Content Creators see only their own drafts and tasks",
      "Failed or Needs action posts always appear first"
    ]
  },
  {
    "id": "compose",
    "n": 2,
    "name": "Compose",
    "group": "Create",
    "permission": "post:view",
    "tabs": [
      {
        "slug": "master-post",
        "label": "Master Post"
      },
      {
        "slug": "per-platform-versions",
        "label": "Per-Platform Versions"
      },
      {
        "slug": "media",
        "label": "Media"
      },
      {
        "slug": "preflight-check",
        "label": "Preflight Check"
      },
      {
        "slug": "preview",
        "label": "Preview"
      },
      {
        "slug": "schedule-publish",
        "label": "Schedule & Publish"
      }
    ],
    "purpose": "Write one master post, let the system adapt it per platform, fix any preflight issue, preview it as each platform shows it, then schedule or publish.",
    "rules": [
      "Publish is disabled until preflight shows zero blocking issues",
      "TikTok variants require the creator to choose privacy and interaction settings each time (platform rule)",
      "Variants inherit master edits until the user unlinks them"
    ]
  },
  {
    "id": "studio",
    "n": 3,
    "name": "Creative Studio",
    "group": "Create",
    "permission": "design:create",
    "tabs": [
      {
        "slug": "start-wizard",
        "label": "Start Wizard"
      },
      {
        "slug": "template-library",
        "label": "Template Library"
      },
      {
        "slug": "template-detail",
        "label": "Template Detail"
      },
      {
        "slug": "campaign-kits",
        "label": "Campaign Kits"
      },
      {
        "slug": "canvas-editor",
        "label": "Canvas Editor"
      },
      {
        "slug": "doodle-tools",
        "label": "Doodle Tools"
      },
      {
        "slug": "ai-generate",
        "label": "AI Generate"
      },
      {
        "slug": "brand-check",
        "label": "Brand Check"
      },
      {
        "slug": "export-resize",
        "label": "Export & Resize"
      }
    ],
    "purpose": "A guided, foolproof design tool built on the DigiSol template library: 220 production masters for every marketing activity of every unit, a brand check that blocks mistakes, and one-click export in every size, including low-bandwidth versions for WhatsApp and slow networks.",
    "rules": [
      "The template library is part of the module, not a separate system: templates open in the Canvas Editor, run through Brand Check and leave through Export & Resize",
      "Internal workspaces see DigiSol masters only; client workspaces see Ad Studio masters with the client’s brand kit only",
      "Brand Check blocks export while a placeholder photo, an empty data field (VERIFY item) or a missing consent record remains",
      "Messaging exports (WhatsApp, SMS links) default to the Lite preset; every preset must meet its size and quality floor",
      "Autosave every 5 s and on blur, 50-step undo",
      "AI images carry C2PA metadata and the AI label flag"
    ]
  },
  {
    "id": "campaigns",
    "n": 4,
    "name": "Campaigns",
    "group": "Plan",
    "permission": "campaign:view",
    "tabs": [
      {
        "slug": "campaign-list",
        "label": "Campaign List"
      },
      {
        "slug": "campaign-builder",
        "label": "Campaign Builder"
      },
      {
        "slug": "content-plan",
        "label": "Content Plan"
      },
      {
        "slug": "a-b-variants",
        "label": "A/B Variants"
      },
      {
        "slug": "boost-paid-ads",
        "label": "Boost & Paid Ads"
      },
      {
        "slug": "results",
        "label": "Results"
      }
    ],
    "purpose": "Group posts under a goal, budget and date range; plan content per week; test variants; boost the best posts with paid budget; see results against the goal.",
    "rules": [
      "A campaign needs a goal (awareness, traffic, leads, sales, engagement) and an end date",
      "A/B winner is chosen at 95% confidence or at the end date, whichever comes first",
      "A boost never spends above its cap; every boost needs a second person to approve it, and client boosts are billed to the client"
    ]
  },
  {
    "id": "calendar",
    "n": 5,
    "name": "Calendar & Scheduler",
    "group": "Plan",
    "permission": "post:view",
    "tabs": [
      {
        "slug": "month-week-day",
        "label": "Month / Week / Day"
      },
      {
        "slug": "queue-time-slots",
        "label": "Queue & Time Slots"
      },
      {
        "slug": "best-time-suggestions",
        "label": "Best-Time Suggestions"
      },
      {
        "slug": "holidays-events",
        "label": "Holidays & Events"
      },
      {
        "slug": "recurring-posts",
        "label": "Recurring Posts"
      }
    ],
    "purpose": "See and move every scheduled post; define posting slots per channel; get best-time suggestions; plan around Cameroonian and international dates.",
    "rules": [
      "Drag-and-drop re-runs preflight for the new slot",
      "Workspace time zone defaults to Africa/Douala (WAT, UTC+1)"
    ]
  },
  {
    "id": "media",
    "n": 6,
    "name": "Media Library",
    "group": "Create",
    "permission": "media:view",
    "tabs": [
      {
        "slug": "all-assets",
        "label": "All Assets"
      },
      {
        "slug": "folders-tags",
        "label": "Folders & Tags"
      },
      {
        "slug": "brand-assets",
        "label": "Brand Assets"
      },
      {
        "slug": "stock-ai-images",
        "label": "Stock & AI Images"
      },
      {
        "slug": "usage-rights-expiry",
        "label": "Usage Rights & Expiry"
      },
      {
        "slug": "trash",
        "label": "Trash"
      }
    ],
    "purpose": "Store, find and reuse images, videos, audio and documents with tags, rights and expiry tracking.",
    "rules": [
      "Every upload is virus-scanned before use",
      "Assets with expired rights cannot be attached to new posts",
      "Trash keeps items 30 days"
    ]
  },
  {
    "id": "channels",
    "n": 7,
    "name": "Channels",
    "group": "Connect",
    "permission": "channel:view",
    "tabs": [
      {
        "slug": "connected-accounts",
        "label": "Connected Accounts"
      },
      {
        "slug": "add-channel",
        "label": "Add Channel"
      },
      {
        "slug": "channel-health",
        "label": "Channel Health"
      },
      {
        "slug": "platform-limits",
        "label": "Platform Limits"
      },
      {
        "slug": "posting-rules",
        "label": "Posting Rules"
      }
    ],
    "purpose": "Connect and monitor social accounts, see each platform’s limits and set workspace posting rules.",
    "rules": [
      "Token expiry warnings at 7 days and 1 day",
      "Health is red when a token is invalid or a permission was removed"
    ]
  },
  {
    "id": "ai",
    "n": 8,
    "name": "AI Hub",
    "group": "Create",
    "permission": "ai:use",
    "tabs": [
      {
        "slug": "copywriter",
        "label": "Copywriter"
      },
      {
        "slug": "image-generator",
        "label": "Image Generator"
      },
      {
        "slug": "voice-over",
        "label": "Voice-over"
      },
      {
        "slug": "hashtag-caption-optimizer",
        "label": "Hashtag & Caption Optimizer"
      },
      {
        "slug": "translator",
        "label": "Translator"
      },
      {
        "slug": "provider-keys-usage",
        "label": "Provider Keys & Usage"
      },
      {
        "slug": "prompt-library",
        "label": "Prompt Library"
      }
    ],
    "purpose": "All AI tools in one place with brand voice applied, cost shown before running, and usage capped per workspace.",
    "rules": [
      "Each run shows estimated credits first",
      "Outputs are suggestions; a human must accept them before they enter a post"
    ]
  },
  {
    "id": "approvals",
    "n": 9,
    "name": "Approvals & Workflow",
    "group": "Collaborate",
    "permission": "post:view",
    "tabs": [
      {
        "slug": "my-approvals",
        "label": "My Approvals"
      },
      {
        "slug": "workflows",
        "label": "Workflows"
      },
      {
        "slug": "client-review-links",
        "label": "Client Review Links"
      },
      {
        "slug": "comments-versions",
        "label": "Comments & Versions"
      },
      {
        "slug": "audit-trail",
        "label": "Audit Trail"
      }
    ],
    "purpose": "Route posts through one or more approval steps, including clients without accounts, with full version history.",
    "rules": [
      "A changed post after approval returns to review",
      "Client review links expire after 14 days by default and can be revoked"
    ]
  },
  {
    "id": "inbox",
    "n": 10,
    "name": "Unified Inbox",
    "group": "Engage",
    "permission": "inbox:view",
    "tabs": [
      {
        "slug": "all-messages",
        "label": "All Messages"
      },
      {
        "slug": "comments",
        "label": "Comments"
      },
      {
        "slug": "direct-messages",
        "label": "Direct Messages"
      },
      {
        "slug": "whatsapp",
        "label": "WhatsApp"
      },
      {
        "slug": "mentions",
        "label": "Mentions"
      },
      {
        "slug": "saved-replies",
        "label": "Saved Replies"
      },
      {
        "slug": "assignments-sla",
        "label": "Assignments & SLA"
      }
    ],
    "purpose": "Answer comments, DMs, WhatsApp and mentions from every platform in one queue with assignment and service-level timers.",
    "rules": [
      "WhatsApp free-form replies only inside the 24-hour customer service window; outside it, an approved template is required",
      "SLA timer pauses outside business hours"
    ]
  },
  {
    "id": "analytics",
    "n": 11,
    "name": "Analytics & Reports",
    "group": "Measure",
    "permission": "analytics:view",
    "tabs": [
      {
        "slug": "overview",
        "label": "Overview"
      },
      {
        "slug": "by-platform",
        "label": "By Platform"
      },
      {
        "slug": "by-campaign",
        "label": "By Campaign"
      },
      {
        "slug": "post-performance",
        "label": "Post Performance"
      },
      {
        "slug": "audience",
        "label": "Audience"
      },
      {
        "slug": "competitors",
        "label": "Competitors"
      },
      {
        "slug": "report-builder-scheduled-reports",
        "label": "Report Builder & Scheduled Reports"
      }
    ],
    "purpose": "Cross-platform performance with like-for-like metrics, competitor benchmarks and scheduled branded reports.",
    "rules": [
      "Metric definitions are normalised and shown on hover",
      "Data freshness label on every chart"
    ]
  },
  {
    "id": "seo",
    "n": 12,
    "name": "SEO & Discoverability",
    "group": "Measure",
    "permission": "seo:view",
    "tabs": [
      {
        "slug": "seo-overview",
        "label": "SEO Overview"
      },
      {
        "slug": "site-audit",
        "label": "Site Audit"
      },
      {
        "slug": "keyword-research",
        "label": "Keyword Research"
      },
      {
        "slug": "social-search-optimizer",
        "label": "Social Search Optimizer"
      },
      {
        "slug": "rank-tracking",
        "label": "Rank Tracking"
      },
      {
        "slug": "local-seo",
        "label": "Local SEO"
      },
      {
        "slug": "ai-search-visibility",
        "label": "AI Search Visibility"
      },
      {
        "slug": "recommendations-tasks",
        "label": "Recommendations & Tasks"
      },
      {
        "slug": "seo-reports",
        "label": "SEO Reports"
      }
    ],
    "purpose": "Audit the client website, research keywords, optimise social posts for search inside platforms, track rankings, local SEO and visibility in AI answers.",
    "rules": [
      "Crawls honour robots.txt and a polite rate",
      "Every finding becomes a task with impact, effort and owner"
    ]
  },
  {
    "id": "geo",
    "n": 13,
    "name": "Audience & Geo",
    "group": "Engage",
    "permission": "contact:view",
    "tabs": [
      {
        "slug": "location-tagging",
        "label": "Location Tagging"
      },
      {
        "slug": "store-branch-locator",
        "label": "Store / Branch Locator"
      },
      {
        "slug": "geo-targeted-campaigns",
        "label": "Geo-Targeted Campaigns"
      },
      {
        "slug": "engagement-heatmap",
        "label": "Engagement Heatmap"
      },
      {
        "slug": "contact-lists",
        "label": "Contact Lists"
      }
    ],
    "purpose": "Use Google Maps to tag locations, publish a branch locator, target campaigns by area and manage consented contact lists.",
    "rules": [
      "Contacts need a recorded consent source and date (Law 2010/021, Law 2024/017)",
      "Heatmaps use aggregated data only"
    ]
  },
  {
    "id": "notifications",
    "n": 14,
    "name": "Notifications",
    "group": "Admin",
    "permission": "workspace:view",
    "tabs": [
      {
        "slug": "notification-center",
        "label": "Notification Center"
      },
      {
        "slug": "channels",
        "label": "Channels"
      },
      {
        "slug": "rules",
        "label": "Rules"
      },
      {
        "slug": "delivery-log",
        "label": "Delivery Log"
      }
    ],
    "purpose": "Choose who is told what, where (in-app, email, SMS, WhatsApp, push) and see what was delivered.",
    "rules": [
      "Critical alerts (publish failed, token lost, payment failed) cannot be switched off for owners",
      "Quiet hours respected except for critical alerts"
    ]
  },
  {
    "id": "billing",
    "n": 15,
    "name": "Billing & Subscriptions",
    "group": "Admin",
    "permission": "billing:view",
    "tabs": [
      {
        "slug": "plan-usage",
        "label": "Plan & Usage"
      },
      {
        "slug": "payment-methods",
        "label": "Payment Methods"
      },
      {
        "slug": "invoices-receipts",
        "label": "Invoices & Receipts"
      },
      {
        "slug": "credits",
        "label": "Credits"
      },
      {
        "slug": "payment-history",
        "label": "Payment History"
      }
    ],
    "purpose": "Pay in XAF with MTN MoMo or Orange Money (cards later), see usage against plan limits, download invoices.",
    "rules": [
      "Mobile money cannot auto-debit: renewal invoices are sent 7 days early with push-to-pay and reminders; 3-day grace then read-only",
      "Invoices are numbered sequentially per tenant"
    ]
  },
  {
    "id": "team",
    "n": 16,
    "name": "Team & Access",
    "group": "Admin",
    "permission": "member:view",
    "tabs": [
      {
        "slug": "users",
        "label": "Users"
      },
      {
        "slug": "roles-permissions",
        "label": "Roles & Permissions"
      },
      {
        "slug": "workspaces",
        "label": "Workspaces"
      },
      {
        "slug": "invitations",
        "label": "Invitations"
      },
      {
        "slug": "sessions-devices",
        "label": "Sessions & Devices"
      }
    ],
    "purpose": "Invite people, give them roles per workspace and control sessions and devices.",
    "rules": [
      "At least one Tenant Owner must exist",
      "MFA required for Owners and Admins",
      "Each workspace is typed Internal (a DigiSol division, product or offer) or Client; only a Super Admin can change the type"
    ]
  },
  {
    "id": "brand",
    "n": 17,
    "name": "Brand Kits",
    "group": "Create",
    "permission": "brandkit:view",
    "tabs": [
      {
        "slug": "logos",
        "label": "Logos"
      },
      {
        "slug": "colours",
        "label": "Colours"
      },
      {
        "slug": "fonts",
        "label": "Fonts"
      },
      {
        "slug": "voice-tone",
        "label": "Voice & Tone"
      },
      {
        "slug": "do-don-t-rules",
        "label": "Do / Don't Rules"
      },
      {
        "slug": "templates",
        "label": "Templates"
      }
    ],
    "purpose": "Store each brand’s logos, colours, fonts, voice and rules so every design and AI output stays on brand.",
    "rules": [
      "One default brand kit per workspace",
      "Colour pairs below WCAG AA contrast are flagged"
    ]
  },
  {
    "id": "security",
    "n": 18,
    "name": "Security & Audit",
    "group": "Admin",
    "permission": "audit:view",
    "tabs": [
      {
        "slug": "audit-log",
        "label": "Audit Log"
      },
      {
        "slug": "login-activity",
        "label": "Login Activity"
      },
      {
        "slug": "bot-threat-events",
        "label": "Bot & Threat Events"
      },
      {
        "slug": "api-keys",
        "label": "API Keys"
      },
      {
        "slug": "data-export-deletion",
        "label": "Data Export & Deletion"
      }
    ],
    "purpose": "See who did what, sign-in and bot events, manage API keys, and handle data export and deletion requests.",
    "rules": [
      "Audit log is append-only and kept 2 years",
      "Deletion requests complete within 30 days with a certificate"
    ]
  },
  {
    "id": "settings",
    "n": 19,
    "name": "Settings",
    "group": "Admin",
    "permission": "workspace:view",
    "tabs": [
      {
        "slug": "profile",
        "label": "Profile"
      },
      {
        "slug": "workspace",
        "label": "Workspace"
      },
      {
        "slug": "language-region",
        "label": "Language & Region"
      },
      {
        "slug": "integrations",
        "label": "Integrations"
      },
      {
        "slug": "webhooks",
        "label": "Webhooks"
      },
      {
        "slug": "developer-api",
        "label": "Developer API"
      }
    ],
    "purpose": "Personal and workspace settings, language (EN/FR), region, integrations, webhooks and the developer API.",
    "rules": [
      "Webhook payloads are signed with HMAC-SHA256",
      "Personal access tokens are shown once"
    ]
  },
  {
    "id": "admin",
    "n": 20,
    "name": "Super Admin",
    "group": "Platform",
    "permission": "platform:admin",
    "tabs": [
      {
        "slug": "dashboard",
        "label": "Dashboard"
      },
      {
        "slug": "tenants",
        "label": "Tenants"
      },
      {
        "slug": "plans-pricing",
        "label": "Plans & Pricing"
      },
      {
        "slug": "platform-app-credentials",
        "label": "Platform App Credentials"
      },
      {
        "slug": "feature-flags",
        "label": "Feature Flags"
      },
      {
        "slug": "support-tickets",
        "label": "Support Tickets"
      }
    ],
    "purpose": "DigiSol staff console to run tenants, plans, platform app credentials, feature flags and support.",
    "rules": [
      "Access needs hardware-key MFA and a DigiSol network or Cloudflare Access",
      "Impersonation is read-only, time-boxed and audited"
    ]
  },
  {
    "id": "video",
    "n": 21,
    "name": "Video Studio",
    "group": "Create",
    "permission": "design:create",
    "tabs": [
      {
        "slug": "video-wizard",
        "label": "Video Wizard"
      },
      {
        "slug": "script-storyboard",
        "label": "Script & Storyboard"
      },
      {
        "slug": "generate-scenes",
        "label": "Generate Scenes"
      },
      {
        "slug": "edit-timeline",
        "label": "Edit Timeline"
      },
      {
        "slug": "voice-music-captions",
        "label": "Voice, Music & Captions"
      },
      {
        "slug": "brand-compliance-check",
        "label": "Brand & Compliance Check"
      },
      {
        "slug": "render-export",
        "label": "Render & Export"
      }
    ],
    "purpose": "Make short AI-generated marketing videos (6 to 60 seconds) from a brief: script, storyboard, generated scenes, voice-over, music, captions and every platform format.",
    "rules": [
      "Cost in credits and XAF is shown before any scene is generated; nothing renders above the workspace video budget",
      "Every video carries content credentials (C2PA) and the platform AI label; it is never shown as real footage",
      "Real people, clients and testimonials only with written consent on file; AI is never used to invent a customer or a result",
      "Brand & Compliance Check must pass before export: logo, colours, captions, safe zones, voice and lexicon"
    ]
  },
  {
    "id": "clients",
    "n": 22,
    "name": "Clients & Portfolio",
    "group": "Workspace",
    "permission": "client:manage",
    "tabs": [
      {
        "slug": "portfolio-overview",
        "label": "Portfolio Overview"
      },
      {
        "slug": "internal-work",
        "label": "Internal Work"
      },
      {
        "slug": "client-accounts",
        "label": "Client Accounts"
      },
      {
        "slug": "contracts-billing",
        "label": "Contracts & Billing"
      },
      {
        "slug": "time-ad-spend",
        "label": "Time & Ad Spend"
      },
      {
        "slug": "client-reports",
        "label": "Client Reports"
      }
    ],
    "purpose": "Keep DigiSol’s own marketing and client work apart: one view of every internal and client workspace, with contracts, time, ad spend, profitability and client reports.",
    "rules": [
      "Every workspace is Internal (DigiSol divisions, products, offers) or Client; the type is set at creation and shown everywhere",
      "Client data never appears in internal reports or AI prompts for another workspace; copying content across workspaces is an explicit, logged action",
      "Internal work is tracked against a division cost centre; client work against a contract and invoiced in XAF",
      "Ad spend for a client is passed through at cost plus the agreed fee, never mixed with DigiSol spend"
    ]
  }
] as const satisfies readonly ModuleDef[];

export function findModule(id: string): ModuleDef | undefined {
  return MODULES.find((m) => m.id === id);
}
