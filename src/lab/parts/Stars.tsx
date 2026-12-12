/** Three stars, the first `earned` of them filled. */
export function Stars({ earned, size = 20 }: { earned: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${earned} of 3 stars`}>
      {[1, 2, 3].map((star) => (
        <svg key={star} className={star <= earned ? "stars__star is-earned" : "stars__star"} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
          <path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z" />
        </svg>
      ))}
    </span>
  );
}
