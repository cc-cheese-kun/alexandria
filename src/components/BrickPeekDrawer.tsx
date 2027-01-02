"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { Maximize2, X } from "lucide-react";

interface BrickPeekDrawerProps {
  brickId: string;
  title: string;
  children: React.ReactNode;
}

/**
 * Side-peek drawer for Next.js Intercepting Route (@modal/(.)bricks/[id]).
 * Keeps the underlying feed/wing scroll & filter state intact while reading a brick.
 */
export function BrickPeekDrawer({
  brickId,
  title,
  children,
}: BrickPeekDrawerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(true);

  // Automatically close drawer if user navigated away from /bricks/* (e.g. clicked author, tag, or /new)
  const isBrickRoute = pathname.startsWith("/bricks/");

  useEffect(() => {
    setOpen(isBrickRoute);
  }, [isBrickRoute, pathname]);

  function handleClose() {
    setOpen(false);
    router.back();
  }

  function handleExpandFullPage() {
    // Hard navigation bypasses the intercepting route so the full page renders cleanly
    window.location.assign(`/bricks/${encodeURIComponent(brickId)}`);
  }

  if (!isBrickRoute) return null;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="alexandria-overlay fixed inset-0 z-40 bg-[#141413]/30 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="alexandria-drawer fixed inset-y-0 right-0 z-50 flex w-full max-w-[780px] flex-col border-l border-[#e4e1d8] bg-white shadow-[-12px_0_40px_rgba(20,20,19,0.12)] focus:outline-none"
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>

          {/* Compact Drawer Utility Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#eae8e1] bg-[#faf9f6]/95 px-4 py-2.5 backdrop-blur sm:px-6">
            <div className="flex min-w-0 items-center gap-2 text-[12.5px] font-medium text-[#6d6a63]">
              <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#141413]/70" />
              <span className="truncate">Quick Peek · Press Esc to return</span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleExpandFullPage}
                title="Open as full page"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#e3e0d8] bg-white px-2.5 py-1 text-[12px] font-medium text-[#4e4c46] transition-colors hover:border-[#141413] hover:text-[#141413]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Full page</span>
              </button>

              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close quick peek"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#6d6a63] transition-colors hover:bg-[#efede6] hover:text-[#141413]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
          </div>

          {/* Scrollable Brick Content */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
