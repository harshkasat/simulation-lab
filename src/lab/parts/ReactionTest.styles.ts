/** The ReactionTest's own styles, injected by the component (tests load parts without a CSS loader). */
export const reactionTestCss = `
.reaction {
  display: grid;
  gap: 14px;
  margin: 0;
}

.reaction__arena {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 280px;
  overflow: hidden;
  border: 4px solid var(--ink);
  border-radius: var(--radius);
  background: var(--sky-soft);
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
}

.reaction__arena:focus-visible {
  outline: 4px solid var(--primary);
  outline-offset: 4px;
}

.reaction__arena.is-locked {
  border-style: dashed;
  background: var(--surface);
  cursor: not-allowed;
}

.reaction__arena.is-waiting {
  background: var(--primary-soft);
}

.reaction__arena.is-go {
  background: var(--sun-soft);
}

.reaction__arena.is-early {
  background: var(--warn-soft);
}

.reaction__arena.is-scored,
.reaction__arena.is-done {
  background: var(--good-soft);
}

.reaction__message {
  position: relative;
  z-index: 2;
  max-width: 85%;
  padding: 8px 16px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.85);
  color: var(--ink);
  font-family: var(--display);
  font-size: 1.35rem;
  font-weight: 800;
  text-align: center;
}

.is-scored .reaction__message {
  animation: reaction-pop 0.35s ease-out;
}

.reaction__round {
  position: absolute;
  right: 14px;
  bottom: 10px;
  z-index: 2;
  color: var(--muted);
  font-size: 0.9rem;
  font-weight: 700;
}

/* The target: a big star with a word on it, so it never relies on colour alone. */
.reaction__target {
  position: absolute;
  z-index: 1;
  color: var(--sun);
  font-size: 11rem;
  line-height: 1;
  -webkit-text-stroke: 5px var(--ink);
  animation: reaction-pop 0.12s ease-out;
}

.reaction__ring {
  position: absolute;
  width: 150px;
  height: 150px;
  border: 5px dashed var(--primary);
  border-radius: 50%;
  animation: reaction-spin 6s linear infinite;
}

.reaction__distraction {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.reaction__shape {
  position: absolute;
  width: 34px;
  height: 34px;
  border: 3px solid var(--ink);
  background: #ff6b4a;
  animation: reaction-drift 3.2s ease-in-out infinite alternate;
}

.reaction__shape.is-a {
  top: 12%;
  left: 8%;
  border-radius: 50%;
}

.reaction__shape.is-b {
  top: 70%;
  left: 14%;
  background: #2d9cff;
  animation-duration: 2.4s;
}

.reaction__shape.is-c {
  top: 18%;
  right: 10%;
  background: #22b573;
  border-radius: 50%;
  animation-duration: 2.8s;
  animation-direction: alternate-reverse;
}

.reaction__shape.is-d {
  top: 64%;
  right: 16%;
  background: var(--primary);
  transform: rotate(45deg);
  animation-duration: 2s;
}

/* The calm distraction is a number to keep count of; it shows only with reduced motion. */
.reaction__count {
  display: none;
  position: absolute;
  top: 12px;
  left: 14px;
  padding: 4px 12px;
  border: 2px solid var(--ink);
  border-radius: 10px;
  background: var(--surface);
  font-weight: 800;
}

@media (prefers-reduced-motion: reduce) {
  .reaction__shape {
    display: none;
  }

  .reaction__count {
    display: block;
  }
}

.reaction__results {
  display: grid;
  gap: 8px;
}

.reaction__runs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.reaction__runs li {
  padding: 4px 12px;
  border: 2px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
}

.reaction__compare {
  margin: 0;
  font-weight: 700;
}

@keyframes reaction-pop {
  from {
    transform: scale(0.7);
  }
  to {
    transform: scale(1);
  }
}

@keyframes reaction-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes reaction-drift {
  from {
    translate: 0 0;
  }
  to {
    translate: 140px 60px;
  }
}

.reaction__shape.is-c,
.reaction__shape.is-d {
  animation-name: reaction-drift-back;
}

@keyframes reaction-drift-back {
  from {
    translate: 0 0;
  }
  to {
    translate: -140px 50px;
  }
}
`;
