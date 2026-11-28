import {
  Compass,
  Flame,
  Heart,
  MapPinned,
  Megaphone,
  MessageSquarePlus,
  Mountain,
  Stamp,
  Star,
  type LucideIcon,
} from "lucide-react";
import type { BadgeIcon as BadgeIconName } from "@/lib/reputation";

const ICONS: Record<BadgeIconName, LucideIcon> = {
  post: MessageSquarePlus,
  posts: Megaphone,
  like: Heart,
  likes: Flame,
  followers: Star,
  found: Compass,
  "found-more": Mountain,
  towns: MapPinned,
  approved: Stamp,
};

/** A badge's picture (decorative: the badge's name is always shown next to it). */
export function BadgeIcon({ icon, className }: { icon: BadgeIconName; className?: string }) {
  const Icon = ICONS[icon];
  return <Icon aria-hidden className={className} />;
}
