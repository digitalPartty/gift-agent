import type { ProfileField } from "@/types/api";
import { cn } from "@/lib/utils";

interface ProfileFieldListProps {
  fields: ProfileField[];
  activeSourceId: string | null;
}

export function ProfileFieldList({ fields, activeSourceId }: ProfileFieldListProps) {
  return (
    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
      {fields.map((field) => {
        const active = field.id === activeSourceId;
        return (
          <li
            key={field.id}
            data-evidence-source={field.id}
            className={cn(
              "rounded-[2px] border px-3 py-2 transition-colors duration-200",
              active ? "border-apricot/70 bg-apricot/10" : "border-paper/10 bg-paper/5",
            )}
          >
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[9.5px] tracking-[0.16em] text-celadon">
                {field.label}
              </span>
              <span className="font-wenkai text-[16px] leading-snug text-paper/95">
                {field.value}
              </span>
            </div>
            <p className="mt-0.5 font-wenkai text-[12.5px] leading-relaxed text-paper/60">
              「{field.quote}」
            </p>
          </li>
        );
      })}
    </ul>
  );
}
