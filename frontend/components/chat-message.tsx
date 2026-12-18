import type { ChatMessage } from "@/types/api";

export function ChatMessageItem({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <li className="flex justify-end">
        <p className="max-w-[88%] rounded-[2px] border border-ink/10 bg-paper-soft px-4 py-3 font-wenkai text-[17px] leading-[1.65] text-ink">
          {message.content}
        </p>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-1.5">
      <span className="flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-ink/65">
        <span className="inline-block size-[5px] bg-apricot" aria-hidden="true" />
        GIFT AGENT
      </span>
      <p className="max-w-[95%] text-[15px] leading-[1.85] text-ink/85">{message.content}</p>
    </li>
  );
}
