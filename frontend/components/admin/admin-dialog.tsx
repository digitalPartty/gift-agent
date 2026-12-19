"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface AdminDialogProps {
  onClose: () => void;
  closeDisabled?: boolean;
  labelledBy: string;
  children: ReactNode;
}

export function AdminDialog({
  onClose,
  closeDisabled = false,
  labelledBy,
  children,
}: AdminDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        if (!closeDisabled) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !closeDisabled) onClose();
      }}
      className="glass-panel m-auto max-h-[calc(100dvh-24px)] w-[min(860px,calc(100vw-24px))] overflow-y-auto rounded-[28px] border-0 p-0 text-fg backdrop:bg-black/35 backdrop:backdrop-blur-sm"
    >
      {children}
    </dialog>
  );
}
