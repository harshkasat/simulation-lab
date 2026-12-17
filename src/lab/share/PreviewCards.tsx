import { ImageResponse } from "next/og";
import type { ReactElement, ReactNode } from "react";
import { drawingFor } from "../../game/MissionDrawings";
import type { Mission, Subject } from "../../game/missions";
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
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: size * 0.16,
        background: "#ffffff",
        border: `4px solid ${INK}`,
        boxShadow: `0 ${size * 0.03}px 0 ${INK}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: size * 0.82, height: size * 0.82, borderRadius: 999, background: "#fff1c7" }}>
        <Drawing id={id} size={size * 0.7} />
      </div>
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
