import { drawingFor } from "./MissionDrawings";
import "./MissionIcon.css";

export function MissionIcon({ id, size = 64 }: { id: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      {drawingFor(id)}
    </svg>
  );
}
