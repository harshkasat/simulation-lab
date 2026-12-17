import type { Metadata } from "next";
import { MISSIONS, type Mission } from "../../game/missions";
import type { Achievement, AchievementCode } from "./Achievement";

/** What a link to the lab shows when it is pasted into WhatsApp, X or a chat: the title, words and card image. */
export class LinkPreview {
  static readonly siteUrl = "https://simulation-lab-pied.vercel.app";
  static readonly product = "Simulation Lab";
  static readonly tagline = "Ask a question, get an experiment you can play";
  static readonly description =
    "Ask a question, get a mission: a real experiment to predict, poke and beat. Science, money, history, geography and the mind, as games for curious kids.";

  /** The short route for a curated mission: it carries the mission's own preview, then opens `/#mission=<id>`. */
  static missionPath(id: string): string {
    return `/m/${id}`;
  }

  /** The route for a shared achievement: it carries the achievement's own card, then opens its mission. */
  static achievementPath(code: string): string {
    return `/a/${code}`;
  }

  constructor(private readonly missions: Mission[] = MISSIONS) {}

  /** The curated mission behind `/m/<id>`, or undefined for an id that is not one (that link falls back to home). */
  missionFor(id: string): Mission | undefined {
    return this.missions.find((mission) => mission.id === id);
  }

  /** The ids that get their own `/m/<id>` page and card. */
  ids(): string[] {
    return this.missions.map((mission) => mission.id);
  }

  /** The site's own preview: the home page and every `#lab=` link (crawlers never see the fragment). */
  siteMetadata(): Metadata {
    const title = `${LinkPreview.product} · ${LinkPreview.tagline}`;
    return {
      metadataBase: new URL(LinkPreview.siteUrl),
      title: { default: title, template: `%s · ${LinkPreview.product}` },
      description: LinkPreview.description,
      applicationName: LinkPreview.product,
      openGraph: { type: "website", siteName: LinkPreview.product, title, description: LinkPreview.description, url: "/" },
      twitter: { card: "summary_large_image", title, description: LinkPreview.description },
    };
  }

  /** A mission's own preview, for `/m/<id>`. Its card image comes from the colocated `opengraph-image`. */
  missionMetadata(mission: Mission): Metadata {
    const title = `${mission.name} · ${LinkPreview.product}`;
    const description = `${mission.recording.question} Predict, experiment and beat the challenge: a ${mission.difficulty.toLowerCase()} ${mission.subject} mission.`;
    return {
      title: mission.name,
      description,
      alternates: { canonical: LinkPreview.missionPath(mission.id) },
      openGraph: { type: "website", siteName: LinkPreview.product, title, description, url: LinkPreview.missionPath(mission.id) },
      twitter: { card: "summary_large_image", title, description },
    };
  }

  /** A shared achievement's preview, for `/a/<code>`. Its card image comes from the colocated `opengraph-image`. */
  achievementMetadata(achievement: Achievement, code: string, codes: AchievementCode): Metadata {
    const mission = codes.missionFor(achievement);
    const title =
      achievement.kind === "badge"
        ? `${codes.badgeFor(achievement)?.name} badge earned`
        : achievement.kind === "rank"
          ? `Ranked up to ${achievement.rank}`
          : `${achievement.stars} ${achievement.stars === 1 ? "star" : "stars"} on ${mission?.name}`;
    const description = mission
      ? `Can you beat my score? Play ${mission.name} in ${LinkPreview.product}: ${mission.recording.question}`
      : `Can you beat my score? ${LinkPreview.description}`;
    const url = LinkPreview.achievementPath(code);
    return {
      title,
      description,
      alternates: { canonical: url },
      openGraph: { type: "website", siteName: LinkPreview.product, title: `${title} · ${LinkPreview.product}`, description, url },
      twitter: { card: "summary_large_image", title: `${title} · ${LinkPreview.product}`, description },
    };
  }
}
