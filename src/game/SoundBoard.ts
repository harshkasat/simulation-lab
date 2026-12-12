/** Notes in Hz, played one after another. */
const TUNES = {
  earn: [660, 880],
  win: [523, 659, 784, 1047],
};
const NOTE_SECONDS = 0.11;
const VOLUME = 0.12;

/** Short reward sounds made with the Web Audio API. Off until the student switches it on. */
export class SoundBoard {
  private context: AudioContext | null = null;
  private enabled = false;

  /** Call from a click: browsers only let sound start after the user has acted. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.context ??= new AudioContext();
      void this.context.resume();
      this.play("earn");
    }
  }

  play(tune: keyof typeof TUNES): void {
    const context = this.context;
    if (!this.enabled || !context) return;
    TUNES[tune].forEach((frequency, index) => {
      const start = context.currentTime + index * NOTE_SECONDS;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.value = frequency;
      // A quick fade so each note is a soft "ping", not a click.
      gain.gain.setValueAtTime(VOLUME, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + NOTE_SECONDS * 2);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + NOTE_SECONDS * 2);
    });
  }
}
