import { LinkPreview } from "@/lab/share/LinkPreview";
import { PreviewCards } from "@/lab/share/PreviewCards";

export const alt = `${LinkPreview.product}: ${LinkPreview.tagline}`;
export const size = PreviewCards.size;
export const contentType = PreviewCards.contentType;

/** The site's card: the home page and every `#lab=` link share it. */
export default function Image() {
  return new PreviewCards().site();
}
