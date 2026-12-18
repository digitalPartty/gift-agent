import type { ChatMessage } from "@/types/api";

export function ChatMessageItem({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <li className="flex justify-end">
        <div className="max-w-[88%]">
          <span className="mb-1 block text-right font-mono text-[9px] tracking-[0.18em] text-fg/55">
            YOU // 你
          </span>
          <p className="hud-corners rounded-[2px] border border-accent/20 bg-surface/80 px-4 py-3 font-wenkai text-[17px] leading-[1.65] text-fg">
            {message.content}
          </p>
        </div>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-1.5">
      <span className="flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-accent/85">
        <span className="inline-block size-1.5 rounded-full bg-accent" aria-hidden="true" />
        GIFT AGENT
      </span>
      <p className="max-w-[95%] text-[15px] leading-[1.85] text-fg/85">{message.content}</p>
    </li>
  );
}
