import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LinkPreview } from "@/lab/share/LinkPreview";
import { OpenMission } from "./OpenMission";

type Props = { params: Promise<{ id: string }> };

const previews = new LinkPreview();

export function generateStaticParams() {
  return previews.ids().map((id) => ({ id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const mission = previews.missionFor((await params).id);
  return mission ? previews.missionMetadata(mission) : {};
}

/** A shareable link to one curated mission: it carries the mission's own preview, then opens the mission. */
export default async function MissionPage({ params }: Props) {
  const mission = previews.missionFor((await params).id);
  if (!mission) redirect("/");
  const href = `/#mission=${mission.id}`;
  return (
    <main className="page">
      <OpenMission href={href} />
      <div className="notice">
        <strong>{mission.name}</strong>
        <p>{mission.recording.question}</p>
        <div className="notice__actions">
          <a className="btn btn--primary" href={href}>
            Play the mission
          </a>
        </div>
      </div>
    </main>
  );
}
