"use client";

import Image from "next/image";
import { GripVertical, X } from "lucide-react";
import type { PreparedImage } from "@/components/social/prepare-image";
import { useDragReorder } from "@/lib/use-drag-reorder";

export type AttachedImage = PreparedImage & { alt: string };

/**
 * The photos attached to a new post. Drag one to change the order (press and
 * hold on touch screens); the others slide out of the way. The grip button
 * moves a photo with the arrow keys.
 */
export function AttachedImages({
  images,
  onChange,
  onRemove,
}: {
  images: AttachedImage[];
  onChange: (images: AttachedImage[]) => void;
  onRemove: (index: number) => void;
}) {
  const { listRef, sortable, liftedKey, settlingKey, announcement, startDrag, onGripKeyDown, liftStyle } = useDragReorder({
    items: images,
    keyOf: (image) => image.preview,
    onChange,
    columns: images.length > 1 ? 2 : 1,
    noun: "Image",
  });

  return (
    <>
      <ul
        ref={listRef}
        className={`mt-2 grid gap-2 ${images.length > 1 ? "grid-cols-2" : ""}`}
        aria-label="Attached images"
        data-dragging={liftedKey ? "" : undefined}
      >
        {images.map((image, index) => {
          const lifted = liftedKey === image.preview;
          return (
            <li
              key={image.preview}
              data-reorder-key={image.preview}
              data-lifted={lifted ? "" : undefined}
              style={liftStyle(image.preview, index)}
              className={`attached-image relative rounded-2xl ${
                lifted ? "z-20" : settlingKey === image.preview ? "z-10" : ""
              }`}
            >
              {/* The entry animation lives on this inner box, so it never holds the drag transform. */}
              <div
                className={`fx-enter overflow-hidden rounded-2xl border bg-raised ${
                  lifted ? "border-white/40 shadow-[0_18px_40px_rgb(0_0_0/0.6)]" : "border-white/10"
                }`}
              >
              <div
                className={`relative aspect-video select-none ${sortable ? (lifted ? "cursor-grabbing" : "cursor-grab") : ""}`}
                onPointerDown={(event) => startDrag(event, image.preview)}
                onContextMenu={(event) => {
                  // Press and hold lifts the photo; don't open the image menu too.
                  if (sortable) event.preventDefault();
                }}
              >
                <Image
                  src={image.preview}
                  alt={image.alt || `Attached image ${index + 1}`}
                  fill
                  unoptimized
                  sizes="300px"
                  draggable={false}
                  className="pointer-events-none object-cover [-webkit-touch-callout:none]"
                />
                {sortable ? (
                  <button
                    type="button"
                    data-reorder-grip
                    aria-label={`Move image ${index + 1} of ${images.length}. Drag, or use the arrow keys.`}
                    onKeyDown={(event) => onGripKeyDown(event, index)}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      startDrag(event, image.preview, true);
                    }}
                    className="absolute top-1.5 left-1.5 inline-flex size-9 touch-none items-center justify-center rounded-full bg-black/75 text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <GripVertical aria-hidden className="size-4" />
                  </button>
                ) : null}
                <span
                  aria-hidden
                  className="absolute bottom-1.5 left-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-black/75 px-1.5 text-xs font-bold text-white tabular-nums"
                  hidden={!sortable}
                >
                  {index + 1}
                </span>
                <button
                  type="button"
                  data-reorder-ignore
                  onClick={() => onRemove(index)}
                  aria-label={`Remove image ${index + 1}`}
                  className="absolute top-1.5 right-1.5 inline-flex size-9 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-white"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </div>
              <label className="block px-2 py-1.5">
                <span className="sr-only">Describe image {index + 1}</span>
                <input
                  value={image.alt}
                  maxLength={420}
                  onChange={(event) => {
                    const alt = event.target.value;
                    onChange(images.map((item, i) => (i === index ? { ...item, alt } : item)));
                  }}
                  placeholder="Describe this image (for screen readers)"
                  className="min-h-9 w-full bg-transparent text-sm text-white placeholder:text-white/45 focus-visible:outline-none"
                />
              </label>
              </div>
            </li>
          );
        })}
      </ul>
      {sortable ? (
        <p className="mt-1.5 px-1 text-xs text-white/55">Drag photos to change their order.</p>
      ) : null}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}
