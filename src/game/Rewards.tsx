import { Fragment, type CSSProperties } from "react";
import { Stars } from "@/lab/parts/Stars";
import type { Achievement } from "@/lab/share/Achievement";
import { ShareOnX } from "@/lab/share/ShareOnX";
import type { Reward } from "./LabGame";

export interface Toast {
  id: number;
  reward: Reward;
  /** A badge or rank-up to brag about; null when the reward has neither. */
  share: Achievement | null;
}

const CONFETTI_PIECES = 36;

/** A burst of paper for the big moments (a right prediction, a solved challenge). Pieces are spread by their index, so every render is the same. */
function Confetti() {
  return (
    <span className="confetti" aria-hidden>
      {Array.from({ length: CONFETTI_PIECES }, (_, index) => (
        <i key={index} style={{ left: `${(index * 37) % 100}%`, animationDelay: `${(index % 9) * 70}ms`, "--turn": `${(index % 5) * 140 + 200}deg` } as CSSProperties} />
      ))}
    </span>
  );
}

/** Rewards pop up here the moment they are earned, and are read out to screen readers. */
export function RewardToasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="rewards" aria-live="polite">
      {toasts.map(({ id, reward, share }) => (
        <Fragment key={id}>
          {reward.celebrate ? <Confetti /> : null}
          <div className={share ? "reward reward--share" : "reward"}>
          <p className="reward__main">
            {reward.xp > 0 ? <span className="reward__xp">+{reward.xp} XP</span> : null}
            <strong>{reward.title}</strong>
            {reward.stars > 0 ? <Stars earned={reward.stars} size={24} /> : null}
          </p>
          {reward.daily > 0 ? (
            <p className="reward__extra">
              Mission of the day bonus <span className="reward__xp reward__xp--small">+{reward.daily} XP</span>
            </p>
          ) : null}
          {reward.badges.map((badge) => (
            <p key={badge.id} className="reward__extra">
              Badge unlocked: <b>{badge.name}</b> <span className="reward__xp reward__xp--small">+{badge.xp} XP</span>
            </p>
          ))}
          {reward.rank ? (
            <p className="reward__extra">
              Rank up! New rank: <b>{reward.rank.name}</b>
            </p>
          ) : null}
          {share ? <ShareOnX achievement={share} small /> : null}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
