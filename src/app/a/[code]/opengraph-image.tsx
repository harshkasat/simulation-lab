import { AchievementCode } from "@/lab/share/Achievement";
import { LinkPreview } from "@/lab/share/LinkPreview";
import { PreviewCards } from "@/lab/share/PreviewCards";

export const alt = `An achievement in ${LinkPreview.product}`;
export const size = PreviewCards.size;
export const contentType = PreviewCards.contentType;

const codes = new AchievementCode();

/** A shared achievement's card; a code that does not decode gets the site's card. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const achievement = codes.decode((await params).code);
  const cards = new PreviewCards();
  return achievement ? cards.achievement(achievement, codes) : cards.site();
}
