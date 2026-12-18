import { Sparkles } from "lucide-react";
import type { ChatMessage } from "@/types/api";

export function ChatMessageItem({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <li className="flex justify-end">
        <p className="bubble bubble-user max-w-[82%] rounded-[20px] rounded-tr-[6px] px-4 py-2.5 text-[15px] leading-[1.55] font-medium">
          {message.content}
        </p>
      </li>
    );
  }

  return (
    <li className="flex items-start gap-2.5">
      <span className="icon-tile mt-0.5 size-8 shrink-0 rounded-[10px]" aria-hidden="true">
        <Sparkles className="size-4" strokeWidth={2} />
      </span>
      <div className="max-w-[82%]">
        <p className="mb-1 ml-1 text-[11px] font-medium text-fg3">Gift Agent</p>
        <div className="bubble bubble-agent rounded-[20px] rounded-tl-[6px] px-4 py-2.5 text-[15px] leading-[1.6] text-fg">
          {message.content}
        </div>
      </div>
    </li>
  );
}
