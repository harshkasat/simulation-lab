/** Styles for Spread and Choice, rendered with React 19 <style> so the parts need no CSS import (tests import the library in Node). */
export const SPREAD_STYLES = `
/* Spread: a map with a big clock, and the Choice control. */

.lab-spread__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px;
  background: #eef8e4;
}

.lab-spread__clock {
  display: grid;
  justify-items: end;
  gap: 2px;
  padding: 8px 14px;
  border: 3px solid var(--ink);
  border-radius: 16px;
  background: var(--surface);
  box-shadow: 0 4px 0 rgba(35, 31, 61, 0.18);
  white-space: nowrap;
}

.lab-spread__clock strong {
  font-family: var(--display);
  font-size: clamp(22px, 3vw, 32px);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.lab-spread__clock small {
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
}

.lab-spread__clock small.is-late {
  color: var(--warn);
}

.lab-spread__news {
  padding: 8px 14px;
  border: 2px solid var(--sun-dark);
  border-radius: 14px 14px 14px 4px;
  background: var(--sun-soft);
  font-weight: 700;
  font-size: 15px;
}

.lab-choice {
  display: grid;
  gap: 8px;
  margin-bottom: 12px;
  border: 0;
}

.lab-choice__label {
  font-weight: 700;
}

.lab-choice__options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 8px;
}

.lab-choice .lab-option {
  justify-content: center;
  text-align: center;
}

.lab-choice .lab-option.is-chosen {
  border-color: var(--primary);
  background: var(--primary-soft);
  box-shadow: 0 3px 0 var(--primary);
}

.lab-choice .lab-option:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.lab-choice .lab-option.is-chosen:disabled {
  opacity: 1;
}
`;
