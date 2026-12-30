import {
  BarChart3,
  Bell,
  Briefcase,
  Brush,
  CalendarDays,
  CreditCard,
  Film,
  FolderOpen,
  Gauge,
  Inbox,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Megaphone,
  PenSquare,
  Palette,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  Radio,
  type LucideIcon,
} from 'lucide-react';

/** Line icons only (Brand Atlas: no emoji icons). */
const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  compose: PenSquare,
  studio: Brush,
  campaigns: Megaphone,
  calendar: CalendarDays,
  media: FolderOpen,
  channels: Radio,
  ai: Sparkles,
  approvals: Workflow,
  inbox: Inbox,
  analytics: BarChart3,
  seo: Search,
  geo: MapPin,
  notifications: Bell,
  billing: CreditCard,
  team: Users,
  brand: Palette,
  security: ShieldCheck,
  settings: Settings,
  admin: KeyRound,
  video: Film,
  clients: Briefcase,
};

export function ModuleIcon({ id }: { id: string }) {
  const Icon = ICONS[id] ?? Gauge;
  return <Icon className="size-[18px] shrink-0 opacity-70" aria-hidden />;
}
