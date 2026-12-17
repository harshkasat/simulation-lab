"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { MissionProvider, type MissionBoard } from "@/lab/parts/mission";
import { Achievements } from "@/lab/share/Achievement";
import type { MissionSteps } from "@/lab/parts/mission";
import { EMPTY_SNAPSHOT, LabGame, type Reward } from "./LabGame";
import { browserProgressStore, type Progress } from "./progress";
import { RewardToasts, type Toast } from "./Rewards";
import { SoundBoard } from "./SoundBoard";
import { missionView, type MissionRun } from "./steps";

interface GameContextValue {
  game: LabGame;
  progress: Progress;
  run: MissionRun;
  steps: MissionSteps;
  soundOn: boolean;
  toggleSound: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function useGame(): GameContextValue {
  const value = useContext(GameContext);
  if (!value) throw new Error("useGame needs a GameProvider above it");
  return value;
}

const TOAST_MS = 4200;
/** A toast with a Share on X button stays long enough to tap it. */
const SHARE_TOAST_MS = 8100;
const serverSnapshot = () => EMPTY_SNAPSHOT;

/** Runs one game for the page: gives the lab parts their mission board and shows each reward as it is earned. */
export function GameProvider({ children }: { children: ReactNode }) {
  const [game] = useState(() => new LabGame(browserProgressStore()));
  const { progress, run, steps } = useSyncExternalStore(game.subscribe, game.snapshot, serverSnapshot);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastCount = useRef(0);
  // Sound is off until asked for.
  const [sounds] = useState(() => new SoundBoard());
  const [soundOn, setSoundOn] = useState(false);
  const toggleSound = useCallback(() => {
    sounds.setEnabled(!soundOn);
    setSoundOn(!soundOn);
  }, [sounds, soundOn]);

  useEffect(
    () =>
      game.onReward((reward: Reward) => {
        const id = ++toastCount.current;
        sounds.play(reward.celebrate ? "win" : "earn");
        const { run, progress } = game.snapshot();
        const share = Achievements.ofReward(reward, run, progress.xp);
        setToasts((shown) => [...shown, { id, reward, share }]);
        window.setTimeout(() => setToasts((shown) => shown.filter((toast) => toast.id !== id)), share ? SHARE_TOAST_MS : TOAST_MS);
      }),
    [game, sounds],
  );

  const board = useMemo<MissionBoard>(() => ({ report: game.handle, view: missionView(run, game.rules) }), [game, run]);
  const value = useMemo(() => ({ game, progress, run, steps, soundOn, toggleSound }), [game, progress, run, steps, soundOn, toggleSound]);

  return (
    <GameContext.Provider value={value}>
      <MissionProvider value={board}>{children}</MissionProvider>
      <RewardToasts toasts={toasts} />
    </GameContext.Provider>
  );
}
