"use client";

import React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

export interface LightboxImage {
  url: string;
  alt: string;
  caption?: string;
}

interface ImageLightboxProps {
  image: LightboxImage | null;
  onClose: () => void;
}

/**
 * Full-viewport warm-ink image lightbox built on Radix Dialog.
 * Supports Esc key, backdrop click, and an accessible close button.
 */
export function ImageLightbox({ image, onClose }: ImageLightboxProps) {
  return (
    <Dialog.Root
      open={Boolean(image)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="alexandria-overlay fixed inset-0 z-50 bg-[#141413]/92 backdrop-blur-[3px]" />
        <Dialog.Content
          onClick={onClose}
          className="alexandria-dialog fixed inset-0 z-50 flex flex-col items-center justify-center p-4 sm:p-8 focus:outline-none"
        >
          <Dialog.Title className="sr-only">
            {image?.alt || "Image preview"}
          </Dialog.Title>
          {image?.caption && (
            <Dialog.Description className="sr-only">
              {image.caption}
            </Dialog.Description>
          )}

          <Dialog.Close asChild>
            <button
              type="button"
              aria-label="Close image preview"
              className="fixed right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/18 bg-[#1f1e1c]/85 text-[#f4f2ec] transition-colors hover:bg-[#31302c] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </Dialog.Close>

          {image && (
            <figure
              className="flex max-h-full max-w-5xl flex-col items-center gap-3.5"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={image.url}
                alt={image.alt}
                className="max-h-[80vh] w-auto max-w-full rounded-xl object-contain shadow-[0_24px_64px_rgba(0,0,0,0.5)]"
              />
              {image.caption && (
                <figcaption className="max-w-2xl text-center text-[14px] leading-relaxed text-[#e6e3db]">
                  {image.caption}
                </figcaption>
              )}
            </figure>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
