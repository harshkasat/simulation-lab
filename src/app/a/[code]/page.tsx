import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AchievementCode } from "@/lab/share/Achievement";
import { LinkPreview } from "@/lab/share/LinkPreview";
import { OpenMission } from "../../m/[id]/OpenMission";

type Props = { params: Promise<{ code: string }> };

const codes = new AchievementCode();
const previews = new LinkPreview();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const achievement = codes.decode(code);
  return achievement ? previews.achievementMetadata(achievement, code, codes) : {};
}

/** A shared achievement: it carries the achievement's own card, then opens its mission so friends can try to beat it. */
export default async function AchievementPage({ params }: Props) {
  const achievement = codes.decode((await params).code);
  if (!achievement) redirect("/");
  const mission = codes.missionFor(achievement);
  const href = mission ? `/#mission=${mission.id}` : "/";
  return (
    <main className="page">
      <OpenMission href={href} />
      <div className="notice">
        <strong>{mission ? mission.name : LinkPreview.product}</strong>
        <p>{mission ? mission.recording.question : LinkPreview.tagline}</p>
        <div className="notice__actions">
          <a className="btn btn--primary" href={href}>
            {mission ? "Play the mission" : "Play a mission"}
          </a>
        </div>
      </div>
    </main>
  );
}
