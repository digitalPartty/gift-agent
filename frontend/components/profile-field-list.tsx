import {
  Aperture,
  Ban,
  CalendarDays,
  Camera,
  Gift,
  Heart,
  MapPin,
  Sparkles,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ProfileField } from "@/types/api";
import { cn } from "@/lib/utils";

const FIELD_META: Record<string, { icon: LucideIcon; tint: string }> = {
  relation: { icon: Heart, tint: "bg-rose-500/15 text-rose-500" },
  occasion: { icon: CalendarDays, tint: "bg-orange-500/15 text-orange-500" },
  budget: { icon: Wallet, tint: "bg-green-500/15 text-green-500" },
  photography: { icon: Camera, tint: "bg-blue-500/15 text-blue-500" },
  tripod: { icon: Gift, tint: "bg-purple-500/15 text-purple-500" },
  camera: { icon: Aperture, tint: "bg-indigo-500/15 text-indigo-500" },
  scent: { icon: Ban, tint: "bg-red-500/15 text-red-500" },
  citywalk: { icon: MapPin, tint: "bg-teal-500/15 text-teal-500" },
};

const DEFAULT_META = { icon: Sparkles, tint: "bg-[var(--accent-soft)] text-accent" };

interface ProfileFieldListProps {
  fields: ProfileField[];
  activeSourceId: string | null;
}

export function ProfileFieldList({ fields, activeSourceId }: ProfileFieldListProps) {
  return (
    <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
      {fields.map((field) => {
        const active = field.id === activeSourceId;
        const { icon: Icon, tint } = FIELD_META[field.id] ?? DEFAULT_META;
        return (
          <li
            key={field.id}
            data-evidence-source={field.id}
            className={cn(
              "glass-card flex items-start gap-2.5 rounded-[18px] px-3.5 py-3 transition-all duration-200",
              active && "source-active",
            )}
          >
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-[10px]",
                tint,
              )}
              aria-hidden="true"
            >
              <Icon className="size-4" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] font-medium text-fg3">{field.label}</span>
                <span className="text-[15px] font-semibold tracking-[-0.01em] text-fg">
                  {field.value}
                </span>
              </div>
              <p className="mt-0.5 text-[12px] leading-relaxed text-fg2">「{field.quote}」</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
