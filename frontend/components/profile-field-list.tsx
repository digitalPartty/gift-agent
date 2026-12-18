import type { ProfileField } from "@/types/api";
import { cn } from "@/lib/utils";

interface ProfileFieldListProps {
  fields: ProfileField[];
  activeSourceId: string | null;
}

export function ProfileFieldList({ fields, activeSourceId }: ProfileFieldListProps) {
  return (
    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
      {fields.map((field, index) => {
        const active = field.id === activeSourceId;
        return (
          <li
            key={field.id}
            data-evidence-source={field.id}
            className={cn(
              "relative rounded-[2px] border px-3 py-2 transition-all duration-200",
              active
                ? "glow-amber border-amber/70 bg-amber/10"
                : "border-fg/10 bg-surface/40 hover:border-fg/20",
            )}
          >
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-2 font-mono text-[9px] text-fg/30"
            >
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="flex items-baseline gap-2 pr-5">
              <span className="font-mono text-[9.5px] tracking-[0.16em] text-accent/85">
                {field.label}
              </span>
              <span className="font-wenkai text-[16px] leading-snug text-fg/95">{field.value}</span>
            </div>
            <p className="mt-0.5 font-wenkai text-[12.5px] leading-relaxed text-fg/55">
              「{field.quote}」
            </p>
          </li>
        );
      })}
    </ul>
  );
}
