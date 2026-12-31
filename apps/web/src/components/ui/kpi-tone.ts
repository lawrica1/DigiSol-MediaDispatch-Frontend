import {
  Activity,
  Calculator,
  CalendarClock,
  CircleCheck,
  CirclePause,
  CircleX,
  ClipboardCheck,
  Clock,
  Coins,
  Cpu,
  Eye,
  FileSearch,
  Frame,
  Globe,
  Heart,
  LifeBuoy,
  ListTodo,
  type LucideIcon,
  MapPin,
  MessageSquare,
  MessagesSquare,
  MousePointerClick,
  OctagonAlert,
  Percent,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldBan,
  Sparkles,
  Tags,
  Timer,
  TrendingUp,
  TriangleAlert,
  UserPlus,
  Users,
  Video,
  Wallet,
} from 'lucide-react';

export type KpiTone = 'brand' | 'blue' | 'green' | 'orange' | 'purple' | 'pink' | 'red';

/** The same icon has the same colour on every screen. Icons not listed use the brand colour. */
const BY_TONE: Partial<Record<KpiTone, LucideIcon[]>> = {
  // Reach and information
  blue: [Eye, Share2, Globe, MapPin, FileSearch, MessagesSquare, Activity, Frame, Search],
  // Done, growing, money
  green: [Send, CircleCheck, TrendingUp, Percent, Wallet, Coins, MessageSquare],
  // Waiting or time-bound
  orange: [CalendarClock, Clock, Timer, CirclePause, ClipboardCheck, ListTodo, LifeBuoy, Calculator, Video],
  // People and AI
  purple: [Users, UserPlus, Sparkles, Cpu, MousePointerClick],
  pink: [Heart, Tags],
  // Needs attention
  red: [TriangleAlert, OctagonAlert, ShieldAlert, ShieldBan, CircleX],
};
const TONE_OF = new Map(
  Object.entries(BY_TONE).flatMap(([tone, icons]) => icons.map((i) => [i, tone as KpiTone] as const)),
);

export const kpiTone = (icon: LucideIcon): KpiTone => TONE_OF.get(icon) ?? 'brand';
