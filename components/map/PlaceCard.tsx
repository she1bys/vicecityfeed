"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Link as LinkIcon, Pencil, Trash2, X } from "lucide-react";
import { categoryLabel, MAP_GROUPS, type CategoryId, type MapLocation, type MapPin } from "@/lib/map";
import { CategoryIcon } from "@/components/map/CategoryIcon";

const card = "pointer-events-auto w-full max-w-sm rounded-2xl border border-white/12 bg-black/90 p-4 shadow-[0_18px_50px_rgb(0_0_0/0.6)] backdrop-blur-md";
const actionButton =
  "tap-press inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/15 px-4 text-sm font-bold text-white transition-colors hover:border-white/45 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-white";
const closeButton =
  "-mt-1 -mr-1 grid size-11 shrink-0 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white";

/** A place (or your pin) that was picked on the map. */
export function PlaceCard({
  item,
  found,
  signedIn,
  staff,
  onToggleFound,
  onCopyLink,
  onEdit,
  onDelete,
  onClose,
}: {
  item: { kind: "location"; location: MapLocation } | { kind: "pin"; pin: MapPin };
  found: boolean;
  signedIn: boolean;
  staff: boolean;
  onToggleFound: () => void;
  onCopyLink: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const headingId = useId();
  const [confirming, setConfirming] = useState(false);
  const isPin = item.kind === "pin";
  const title = isPin ? item.pin.title : item.location.title;
  const text = isPin ? item.pin.note : item.location.description;
  const editable = isPin || (staff && !item.location.official);

  return (
    <section aria-labelledby={headingId} data-place-card className={card}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-vice-pink text-accent-ink">
          <CategoryIcon id={isPin ? "pin" : item.location.category} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-[0.12em] text-white/70 uppercase">{isPin ? "Your pin" : categoryLabel(item.location.category)}</p>
          <h2 id={headingId} className="font-display text-xl leading-tight font-extrabold break-words text-white">
            {title}
          </h2>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} className={closeButton}>
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {text ? <p className="mt-2 text-[15px] leading-relaxed break-words text-white/80">{text}</p> : null}
      {!isPin ? (
        <p className="mt-2 text-xs text-white/60">{item.location.official ? "Named on Rockstar's official map." : "Added by the Vice City Feed team."}</p>
      ) : (
        <p className="mt-2 text-xs text-white/60">Only you can see your pins.</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {!isPin ? (
          signedIn ? (
            <button
              type="button"
              aria-pressed={found}
              onClick={onToggleFound}
              className={`tap-press inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                found ? "bg-vice-pink text-accent-ink hover:bg-white hover:text-black" : "bg-white text-black hover:bg-vice-pink hover:text-accent-ink"
              }`}
            >
              <Check aria-hidden className="size-4" />
              {found ? "Found" : "Mark as found"}
            </button>
          ) : (
            <Link href="/login/?next=/map/" className="tap-press inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-black hover:bg-vice-pink hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              Sign in to track it
            </Link>
          )
        ) : null}
        {!isPin ? (
          <button type="button" onClick={onCopyLink} className={actionButton}>
            <LinkIcon aria-hidden className="size-4" />
            Copy link
          </button>
        ) : null}
        {editable ? (
          <>
            <button type="button" onClick={onEdit} className={actionButton}>
              <Pencil aria-hidden className="size-4" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                // A second press deletes, so a slip does not.
                if (!confirming) return setConfirming(true);
                onDelete();
              }}
              onBlur={() => setConfirming(false)}
              className={`${actionButton} ${confirming ? "border-[#ff8a8a] text-[#ff8a8a]" : ""}`}
            >
              <Trash2 aria-hidden className="size-4" />
              <span aria-live="polite">{confirming ? "Press again to delete" : "Delete"}</span>
            </button>
          </>
        ) : null}
      </div>
    </section>
  );
}

export type Draft = {
  kind: "pin" | "location";
  /** Set when changing an existing pin or place. */
  id?: string;
  category: CategoryId;
  title: string;
  text: string;
  x: number;
  y: number;
};

/** Name a new pin (or, for staff, a place for everyone) and save it. */
export function PlaceEditor({
  draft,
  saving,
  error,
  onSave,
  onCancel,
}: {
  draft: Draft;
  saving: boolean;
  error: string | null;
  onSave: (draft: Draft) => void;
  onCancel: () => void;
}) {
  const uid = useId();
  const [title, setTitle] = useState(draft.title);
  const [text, setText] = useState(draft.text);
  const [category, setCategory] = useState<CategoryId>(draft.category);
  const isPin = draft.kind === "pin";
  const heading = draft.id ? (isPin ? "Edit your pin" : "Edit this place") : isPin ? "New pin" : "New place for everyone";

  function submit(event: FormEvent) {
    event.preventDefault();
    onSave({ ...draft, title, text, category });
  }

  const field =
    "mt-1 w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2.5 text-base text-white placeholder:text-white/45 focus-visible:border-white/60 focus-visible:outline-2 focus-visible:outline-white md:text-[15px]";
  return (
    <form onSubmit={submit} aria-labelledby={`${uid}-heading`} data-place-editor className={card}>
      <div className="flex items-start justify-between gap-3">
        <h2 id={`${uid}-heading`} className="font-display text-xl font-extrabold text-white">
          {heading}
        </h2>
        <button type="button" aria-label="Cancel" onClick={onCancel} className={closeButton}>
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {!isPin ? (
        <label className="mt-3 block text-sm font-semibold text-white" htmlFor={`${uid}-category`}>
          Category
          <select id={`${uid}-category`} value={category} onChange={(event) => setCategory(event.target.value as CategoryId)} className={field}>
            {MAP_GROUPS.map((group) => (
              <optgroup key={group.id} label={group.label}>
                {group.categories.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      ) : null}
      <label className="mt-3 block text-sm font-semibold text-white" htmlFor={`${uid}-title`}>
        Name
        <input
          id={`${uid}-title`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={isPin ? 60 : 80}
          required
          autoFocus
          autoComplete="off"
          placeholder={isPin ? "e.g. Stash spot" : "e.g. Fleeca Bank, Downtown"}
          className={field}
        />
      </label>
      <label className="mt-3 block text-sm font-semibold text-white" htmlFor={`${uid}-text`}>
        {isPin ? "Note" : "Description"} <span className="font-normal text-white/60">(optional)</span>
        <textarea
          id={`${uid}-text`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={isPin ? 280 : 500}
          rows={2}
          className={`${field} resize-none`}
        />
      </label>
      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold text-[#ff8a8a]">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="tap-press inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-vice-pink px-5 text-sm font-bold text-accent-ink hover:bg-white hover:text-black disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onCancel} className={`${actionButton} flex-1`}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Shown when a signed-out visitor tries to add a pin. */
export function SignInCard({ onClose }: { onClose: () => void }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={card}>
      <div className="flex items-start justify-between gap-3">
        <h2 id={headingId} className="font-display text-xl font-extrabold text-white">
          Sign in to add pins
        </h2>
        <button type="button" aria-label="Close" onClick={onClose} className={closeButton}>
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <p className="mt-2 text-[15px] leading-relaxed text-white/80">Your pins and the places you&rsquo;ve found are saved to your account, on every device.</p>
      <div className="mt-4 flex gap-2">
        <Link href="/login/?next=/map/" className="tap-press inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-vice-pink px-4 text-sm font-bold text-accent-ink hover:bg-white hover:text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          Sign in
        </Link>
        <Link href="/signup/" className={`${actionButton} flex-1`}>
          Join
        </Link>
      </div>
    </section>
  );
}
