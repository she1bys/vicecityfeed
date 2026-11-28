import { Lock } from "lucide-react";
import { BadgeIcon } from "@/components/reputation/BadgeIcon";
import {
  BADGES,
  badgeProgress,
  levelFor,
  POINTS,
  reputationPoints,
  type ReputationStats,
} from "@/lib/reputation";

const number = (value: number) => value.toLocaleString("en-US");

/** A member's level, rep and badges, on their profile. */
export function ReputationCard({ stats, handle }: { stats: ReputationStats; handle: string }) {
  const level = levelFor(reputationPoints(stats));
  const span = level.next - level.floor;
  const into = level.points - level.floor;
  const percent = Math.round((into / span) * 100);
  const badges = BADGES.map((badge) => ({ badge, ...badgeProgress(badge, stats) }));
  const earned = badges.filter((entry) => entry.earned).length;

  return (
    <section
      aria-labelledby="profile-reputation"
      className="mt-8 rounded-2xl border border-white/10 bg-surface p-5 sm:p-7"
      data-reputation
    >
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 id="profile-reputation" className="leonida-kicker">
            Reputation
          </h2>
          <p className="poster-title mt-2 text-5xl text-white" data-level={level.level}>
            Level {level.level}
          </p>
          <p className="mt-1 text-base font-semibold text-white">{level.title}</p>
        </div>
        <p className="shrink-0 text-right text-sm text-white/80">
          <span className="block text-2xl font-extrabold text-white tabular-nums">{number(level.points)}</span>
          rep
        </p>
      </div>

      <div
        role="progressbar"
        aria-label={`Progress to level ${level.level + 1}`}
        aria-valuemin={0}
        aria-valuemax={span}
        aria-valuenow={into}
        aria-valuetext={`${number(into)} of ${number(span)} rep`}
        className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10"
      >
        <div className="h-full rounded-full bg-vice-pink" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-sm text-white/80">
        {number(level.next - level.points)} rep to level {level.level + 1}
      </p>

      <div className="mt-6 flex items-baseline justify-between gap-3">
        <h3 className="text-base font-bold text-white">Badges</h3>
        <p className="text-sm text-white/80 tabular-nums">
          {earned} of {badges.length} earned
        </p>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:grid-cols-3">
        {badges.map(({ badge, value, earned: isEarned }) => (
          <li
            key={badge.id}
            data-badge={badge.id}
            data-earned={isEarned ? "true" : "false"}
            className={`flex items-center gap-3 rounded-xl border p-3 ${
              isEarned ? "border-white/20 bg-white/[0.06]" : "border-dashed border-white/15"
            }`}
          >
            <span
              className={`relative inline-flex size-11 shrink-0 items-center justify-center rounded-full ${
                isEarned ? "bg-vice-pink text-accent-ink" : "bg-white/[0.06] text-white/60"
              }`}
            >
              <BadgeIcon icon={badge.icon} className="size-5" />
              {isEarned ? null : (
                <Lock aria-hidden className="absolute -right-0.5 -bottom-0.5 size-4 rounded-full bg-surface p-0.5 text-white/70" />
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-white">{badge.title}</span>
              <span className="block text-xs leading-snug text-white/75">{badge.description}</span>
              <span className="mt-0.5 block text-xs font-semibold text-white/85 tabular-nums">
                {isEarned ? "Earned" : `${number(value)} / ${number(badge.goal)}`}
              </span>
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-5 text-sm leading-relaxed text-white/75">
        {`@${handle} earns rep for posting (+${POINTS.posts}), likes from others (+${POINTS.likes}), followers (+${POINTS.followers}), places found on the Map (+${POINTS.found}) and suggested places staff add (+${POINTS.approved}).`}
      </p>
    </section>
  );
}
