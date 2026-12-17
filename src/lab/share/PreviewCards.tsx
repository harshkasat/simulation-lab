import { ImageResponse } from "next/og";
import type { ReactElement, ReactNode } from "react";
import { drawingFor } from "../../game/MissionDrawings";
import { RANKS } from "../../game/catalogue";
import type { Mission, Subject } from "../../game/missions";
import { AchievementCode, type Achievement } from "./Achievement";
import { LinkPreview } from "./LinkPreview";

type Font = { name: string; data: ArrayBuffer; weight: 600 | 700 | 800; style: "normal" };

/** The app's own faces (Fredoka for display, Nunito for text), fetched as TrueType, which is what `ImageResponse` reads. */
class PreviewFonts {
  private static readonly css = "https://fonts.googleapis.com/css2?family=Fredoka:wght@600&family=Nunito:wght@700;800";
  private loading: Promise<Font[]> | null = null;

  /** The faces, fetched once; an empty list (the built-in fallback face) when the network is not there. */
  load(): Promise<Font[]> {
    this.loading ??= this.fetchAll().catch(() => []);
    return this.loading;
  }

  private async fetchAll(): Promise<Font[]> {
    const css = await (await fetch(PreviewFonts.css)).text();
    const faces = [...css.matchAll(/font-family: '([^']+)';[^}]*?font-weight: (\d+);[^}]*?src: url\(([^)]+)\) format\('truetype'\)/g)];
    if (faces.length === 0) throw new Error("no fonts");
    return Promise.all(
      faces.map(async ([, name, weight, url]) => ({
        name,
        weight: Number(weight) as Font["weight"],
        style: "normal" as const,
        data: await (await fetch(url)).arrayBuffer(),
      })),
    );
  }
}

const fonts = new PreviewFonts();

const INK = "#231f3d";
const PAGE = "#fff8ec";
const PRIMARY = "#5746e8";
const SUN = "#ffc533";
const DISPLAY = "Fredoka, Nunito";
const TEXT = "Nunito";

const SUBJECTS: Record<Subject, { label: string; background: string; color: string }> = {
  physics: { label: "Physics", background: "#ebe8ff", color: "#3d2fc0" },
  finance: { label: "Finance", background: "#fff1c7", color: "#8a5a00" },
  history: { label: "History", background: "#ffe6e0", color: "#b23122" },
  geography: { label: "Geography", background: "#dcf6e7", color: "#0b6e44" },
  psychology: { label: "Psychology", background: "#ffd9ec", color: "#9c2463" },
};

/** Draws the 1200 x 630 link-preview cards: one per curated mission and one for the site. */
export class PreviewCards {
  static readonly size = { width: 1200, height: 630 };
  static readonly contentType = "image/png";

  async mission(mission: Mission): Promise<ImageResponse> {
    const subject = SUBJECTS[mission.subject];
    return this.render(
      <Frame>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, alignSelf: "stretch", paddingRight: 48 }}>
          <div style={{ display: "flex", gap: 14 }}>
            <Chip background={subject.background} color={subject.color}>
              {subject.label}
            </Chip>
            <Chip background={SUN} color={INK}>
              {mission.difficulty}
            </Chip>
          </div>
          <div style={{ display: "flex", fontFamily: DISPLAY, fontWeight: 600, fontSize: mission.name.length > 16 ? 76 : 92, lineHeight: 1.02, color: INK, marginTop: 30 }}>
            {mission.name}
          </div>
          {/* A mission named after its question would say it twice. */}
          {mission.recording.question.toLowerCase() === mission.name.toLowerCase() ? null : (
            <div style={{ display: "flex", fontFamily: TEXT, fontWeight: 700, fontSize: 36, lineHeight: 1.25, color: "#5f5b7a", marginTop: 22 }}>
              {mission.recording.question}
            </div>
          )}
          <Footer />
        </div>
        <Tile id={mission.id} size={430} />
      </Frame>,
    );
  }

  /** A student's shared achievement: stars on a mission, a badge or a new rank, with a challenge to friends. */
  async achievement(achievement: Achievement, codes = new AchievementCode()): Promise<ImageResponse> {
    const mission = codes.missionFor(achievement);
    const badge = codes.badgeFor(achievement);
    const level = RANKS.findIndex((rank) => rank.name === achievement.rank) + 1;
    const view =
      achievement.kind === "badge"
        ? { chip: "Badge unlocked", title: badge?.name ?? "", line: badge?.how ?? "", xp: badge?.xp ?? 0, dare: "Can you get it too?" }
        : achievement.kind === "rank"
          ? { chip: "Rank up!", title: `Ranked up to ${achievement.rank}`, line: `Level ${level} of ${RANKS.length}`, xp: 0, dare: "Can you catch me?" }
          : { chip: "Mission complete!", title: mission?.name ?? "", line: "", xp: achievement.xp, dare: "Can you beat my score?" };
    return this.render(
      <Frame>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, alignSelf: "stretch", paddingRight: 40 }}>
          <div style={{ display: "flex", gap: 14 }}>
            <Chip background={SUN} color={INK}>
              {view.chip}
            </Chip>
            <Chip background="#ebe8ff" color="#3d2fc0">
              {achievement.rank}
            </Chip>
          </div>
          <div style={{ display: "flex", fontFamily: DISPLAY, fontWeight: 600, fontSize: view.title.length > 18 ? 68 : 84, lineHeight: 1.02, color: INK, marginTop: 24 }}>
            {view.title}
          </div>
          {achievement.kind === "mission" ? (
            <div style={{ display: "flex", gap: 14, marginTop: 18 }}>
              {[1, 2, 3].map((star) => (
                <BigStar key={star} filled={star <= achievement.stars} />
              ))}
            </div>
          ) : (
            <div style={{ display: "flex", fontFamily: TEXT, fontWeight: 700, fontSize: 34, color: "#5f5b7a", marginTop: 16 }}>{view.line}</div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 22 }}>
            {view.xp > 0 ? (
              <div style={{ display: "flex", padding: "6px 24px", borderRadius: 999, background: SUN, border: `3px solid ${INK}`, fontFamily: DISPLAY, fontWeight: 600, fontSize: 38, color: INK }}>
                {`+${view.xp} XP`}
              </div>
            ) : null}
            <div style={{ display: "flex", fontFamily: TEXT, fontWeight: 800, fontSize: 38, color: PRIMARY }}>{view.dare}</div>
          </div>
          <Footer />
        </div>
        {achievement.kind === "mission" && mission ? (
          <Tile id={mission.id} size={400} />
        ) : (
          <Medal size={400}>{achievement.kind === "badge" ? <TrophyIcon size={240} /> : <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 220, color: INK }}>{level}</span>}</Medal>
        )}
      </Frame>,
    );
  }

  async site(): Promise<ImageResponse> {
    return this.render(
      <Frame column>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <Drawing id="flask" size={128} />
          <div style={{ display: "flex", fontFamily: DISPLAY, fontWeight: 600, fontSize: 108, color: INK, lineHeight: 1 }}>{LinkPreview.product}</div>
        </div>
        <div style={{ display: "flex", fontFamily: TEXT, fontWeight: 800, fontSize: 46, color: PRIMARY, marginTop: 20 }}>{LinkPreview.tagline}</div>
        <div style={{ display: "flex", fontFamily: TEXT, fontWeight: 700, fontSize: 32, color: "#5f5b7a", marginTop: 14 }}>
          Missions in physics, money, history, geography and the mind
        </div>
        <div style={{ display: "flex", gap: 26, marginTop: "auto" }}>
          {["orbit", "rocket", "pendulum", "lemonade", "rabbits"].map((id) => (
            <Tile key={id} id={id} size={196} />
          ))}
        </div>
      </Frame>,
    );
  }

  private async render(card: ReactElement): Promise<ImageResponse> {
    return new ImageResponse(card, { ...PreviewCards.size, fonts: await fonts.load() });
  }
}

function Frame({ children, column = false }: { children: ReactNode; column?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: column ? "column" : "row",
        alignItems: column ? "flex-start" : "center",
        width: "100%",
        height: "100%",
        padding: 60,
        background: PAGE,
        fontFamily: TEXT,
        borderBottom: `18px solid ${PRIMARY}`,
      }}
    >
      {children}
    </div>
  );
}

function Chip({ children, background, color }: { children: ReactNode; background: string; color: string }) {
  return (
    <div style={{ display: "flex", padding: "10px 26px", borderRadius: 999, background, color, fontFamily: TEXT, fontWeight: 800, fontSize: 30 }}>
      {children}
    </div>
  );
}

function Footer() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: "auto", fontFamily: TEXT, fontWeight: 800, fontSize: 28, color: PRIMARY }}>
      <Drawing id="flask" size={48} />
      {`${LinkPreview.product} · ${LinkPreview.tagline}`}
    </div>
  );
}

/** A mission drawing on a white card with the app's flat drop shadow and a sunny disc behind it. */
function Tile({ id, size }: { id: string; size: number }) {
  return (
    <Medal size={size}>
      <Drawing id={id} size={size * 0.7} />
    </Medal>
  );
}

const STAR_PATH = "M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z";

/** A star the size of a thumbnail's headline: sunny and filled when earned, an outline when not. */
function BigStar({ filled }: { filled: boolean }) {
  return (
    <svg width={86} height={86} viewBox="0 0 24 24">
      <path d={STAR_PATH} fill={filled ? SUN : "#ffffff"} stroke={filled ? INK : "#c9c4e0"} strokeWidth={1.6} strokeLinejoin="round" />
    </svg>
  );
}

function TrophyIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path
        d="M7 3h10v3h3v2a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.4 12H8a4 4 0 0 1-4-4V6h3zm0 5H6a2 2 0 0 0 1.2 1.8zm10 0v1.8A2 2 0 0 0 18 8z"
        fill={SUN}
        stroke={INK}
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A white card with the app's flat drop shadow and a sunny disc holding anything: a drawing, a trophy, a level number. */
function Medal({ size, children }: { size: number; children: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: size, height: size, flexShrink: 0, borderRadius: size * 0.16, background: "#ffffff", border: `4px solid ${INK}`, boxShadow: `0 ${size * 0.03}px 0 ${INK}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: size * 0.82, height: size * 0.82, borderRadius: 999, background: "#fff1c7" }}>{children}</div>
    </div>
  );
}

function Drawing({ id, size }: { id: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      {drawingFor(id)}
    </svg>
  );
}
