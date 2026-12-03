"use client";
import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
export function Dialog({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  return (
    <D.Root
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <D.Portal>
        <D.Overlay className="overlay" />
        <D.Content
          aria-describedby={undefined}
          className={"dialog " + (wide ? "wide" : "")}
        >
          <div className="dialog-head">
            <D.Title>{title}</D.Title>
            <D.Close className="icon-btn" aria-label="ปิด">
              <X size={19} />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
