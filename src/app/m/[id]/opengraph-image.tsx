import { LinkPreview } from "@/lab/share/LinkPreview";
import { PreviewCards } from "@/lab/share/PreviewCards";

export const alt = `A mission in ${LinkPreview.product}`;
export const size = PreviewCards.size;
export const contentType = PreviewCards.contentType;

const previews = new LinkPreview();

export function generateStaticParams() {
  return previews.ids().map((id) => ({ id }));
}

/** A curated mission's card; an unknown id gets the site's card. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const mission = previews.missionFor((await params).id);
  const cards = new PreviewCards();
  return mission ? cards.mission(mission) : cards.site();
}
