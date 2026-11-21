import {
  Banknote,
  Building2,
  Cross,
  Crosshair,
  Dumbbell,
  Fish,
  Flag,
  Fuel,
  Gem,
  Landmark,
  MapPin,
  Music,
  Rocket,
  Scissors,
  Shield,
  Shirt,
  SprayCan,
  Star,
  Store,
  Swords,
  Target,
  Trees,
  Utensils,
  Vault,
  Warehouse,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { CATEGORY_IDS, type CategoryId } from "@/lib/map";

const ICONS: Record<CategoryId | "pin", LucideIcon> = {
  town: Building2,
  landmark: Landmark,
  nature: Trees,
  atm: Banknote,
  gym: Dumbbell,
  club: Music,
  ammunation: Crosshair,
  hospital: Cross,
  police: Shield,
  bank: Vault,
  store: Store,
  jewelry: Gem,
  paynspray: SprayCan,
  modshop: Wrench,
  gas: Fuel,
  garage: Warehouse,
  clothes: Shirt,
  barber: Scissors,
  food: Utensils,
  golf: Flag,
  fishing: Fish,
  range: Target,
  stunt: Rocket,
  collectible: Star,
  mission: Swords,
  pin: MapPin,
};

export function CategoryIcon({ id, className }: { id: CategoryId | "pin"; className?: string }) {
  const Icon = ICONS[id];
  return <Icon aria-hidden className={className} strokeWidth={2.2} />;
}

/**
 * Every icon, drawn once off screen: the map reads their SVG markup for its
 * markers (Leaflet draws markers outside React).
 */
export function IconSprite({ spriteRef }: { spriteRef: React.Ref<HTMLDivElement> }) {
  return (
    <div ref={spriteRef} hidden>
      {[...CATEGORY_IDS, "pin" as const].map((id) => (
        <span key={id} data-icon={id}>
          <CategoryIcon id={id} />
        </span>
      ))}
    </div>
  );
}
