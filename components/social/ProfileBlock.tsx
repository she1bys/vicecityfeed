"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Ban, Loader2 } from "lucide-react";
import { setBlocked } from "@/app/actions/messages";
import { loadSupabase } from "@/lib/supabase";
import { useAccount } from "@/lib/use-account";
import { releaseModal } from "@/lib/use-presence";

type BlockState = {
  /** null until looked up (or when signed out / your own profile). */
  iBlocked: boolean | null;
  blockedMe: boolean | null;
  pending: boolean;
  /** Block (true) or unblock (false) this profile. */
  change: (block: boolean) => void;
};

const BlockContext = createContext<BlockState>({ iBlocked: null, blockedMe: null, pending: false, change: () => {} });

export const useProfileBlock = () => useContext(BlockContext);

/**
 * The viewer's block status with the profile being shown. Profile pages are
 * cached for everyone, so this is looked up in the browser.
 */
export function ProfileBlockProvider({ profileId, children }: { profileId: string; children: ReactNode }) {
  const { userId } = useAccount();
  const router = useRouter();
  const [status, setStatus] = useState<{ for: string; iBlocked: boolean; blockedMe: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const viewing = userId && userId !== profileId ? `${userId}:${profileId}` : null;

  useEffect(() => {
    if (!viewing) return;
    let cancelled = false;
    void loadSupabase().then(async (supabase) => {
      if (!supabase || cancelled) return;
      const { data } = await supabase.rpc("block_status", { p_other: profileId });
      const row = (Array.isArray(data) ? data[0] : data) as { i_blocked?: boolean; blocked_me?: boolean } | null;
      if (!cancelled && row) setStatus({ for: viewing, iBlocked: Boolean(row.i_blocked), blockedMe: Boolean(row.blocked_me) });
    });
    return () => {
      cancelled = true;
    };
  }, [viewing, profileId]);

  const known = status && status.for === viewing ? status : null;
  const value: BlockState = {
    iBlocked: known?.iBlocked ?? null,
    blockedMe: known?.blockedMe ?? null,
    pending,
    change: (block) => {
      if (!viewing) return;
      const before = known;
      setStatus({ for: viewing, iBlocked: block, blockedMe: before?.blockedMe ?? false });
      startTransition(async () => {
        const result = await setBlocked(profileId, block);
        if (!result.ok) setStatus(before);
        // Feeds, follows and counts change with a block.
        router.refresh();
      });
    },
  };

  return <BlockContext.Provider value={value}>{children}</BlockContext.Provider>;
}

/** The profile's posts, or a notice in their place while a block stands. */
export function ProfilePostsGate({ handle, children }: { handle: string; children: ReactNode }) {
  const { iBlocked, blockedMe, pending, change } = useProfileBlock();

  if (iBlocked) {
    return (
      <div role="status" className="mt-3 rounded-2xl border border-white/10 bg-surface p-5 sm:p-6">
        <p className="flex items-center gap-2 text-base font-bold text-white">
          <Ban aria-hidden className="size-5 text-[#ff8a8a]" />
          You blocked @{handle}
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-white/75">
          You won&apos;t see each other&apos;s posts or replies, and they can&apos;t follow you, like or reply to your posts, or
          message you. They aren&apos;t told.
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => change(false)}
          className="tap-press mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-black hover:bg-vice-pink hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-70"
        >
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          Unblock @{handle}
        </button>
      </div>
    );
  }
  if (blockedMe) {
    return (
      <p role="status" className="mt-3 rounded-2xl border border-white/10 bg-surface p-5 text-base text-white/85">
        @{handle}&apos;s posts aren&apos;t available to you.
      </p>
    );
  }
  return <>{children}</>;
}

/** "Block @x?" confirmation, as a bottom sheet on phones and a card on desktop. */
export function BlockConfirmDialog({
  handle,
  closing = false,
  onConfirm,
  onClose,
}: {
  handle: string;
  closing?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // As it animates out, the page behind is usable straight away.
  useEffect(() => {
    if (closing) releaseModal(ref.current);
  }, [closing]);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="block-confirm-title"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-closing={closing ? "true" : undefined}
      className="message-sheet motion-dialog m-0 mt-auto w-full max-w-none bg-transparent p-0 text-white backdrop:bg-transparent sm:m-auto sm:w-[22rem]"
    >
      <div aria-hidden className="dialog-scrim" onClick={onClose} />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="message-sheet-panel motion-dialog-panel rounded-t-[1.75rem] border border-white/10 bg-surface px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none sm:rounded-3xl sm:pt-5 sm:pb-5"
      >
        <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25 sm:hidden" />
        <h2 id="block-confirm-title" className="text-lg font-extrabold text-white">
          Block @{handle}?
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-white/75">
          You won&apos;t see each other&apos;s posts or replies. They can&apos;t follow you, like or reply to your posts, or
          message you, and you&apos;ll both stop following each other. They aren&apos;t told.
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="tap-press min-h-11 flex-1 rounded-full bg-white/[0.08] text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="tap-press min-h-11 flex-1 rounded-full bg-[#ff5a5a] text-sm font-bold text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Block
          </button>
        </div>
      </div>
    </dialog>
  );
}
