const SAMPLE_COUNT = 5;
const SECOND = 1000;
const ROUNDING_MARGIN = 0.75;
const CADENCE_CHANGE = 0.2;

/** Count successful draws over real elapsed time. A batch straddling two timer
 * ticks should not turn a steady video into alternating high and low readings. */
export class FrameRate {
  private readonly samples: { frames: number; elapsed: number }[] = [];
  private displayed = 0;
  private candidate = 0;

  reset() {
    this.samples.length = 0;
    this.displayed = 0;
    this.candidate = 0;
  }

  sample(frames: number, elapsed: number) {
    if (!frames || !(elapsed > 0)) {
      this.reset();
      return 0;
    }
    const current = frames * SECOND / elapsed;
    // Discard stale history on a throttled timer or an abrupt change in cadence.
    if (elapsed > 2 * SECOND) {
      this.reset();
      return Math.round(current);
    }
    if (Math.abs(current - this.displayed) > Math.max(3, this.displayed * CADENCE_CHANGE)) {
      this.reset();
    }
    this.samples.push({ frames, elapsed });
    if (this.samples.length > SAMPLE_COUNT) this.samples.shift();
    let total = 0, duration = 0;
    for (const sample of this.samples) {
      total += sample.frames;
      duration += sample.elapsed;
    }
    const mean = total * SECOND / duration;
    // Confirm a one-FPS change on the next tick. Larger changes need no confirmation.
    const stable = this.displayed > 0 && Math.abs(mean - this.displayed) < ROUNDING_MARGIN;
    const next = stable ? this.displayed : Math.round(mean);
    if (!this.displayed || next === this.candidate || Math.abs(next - this.displayed) > 1) this.displayed = next;
    this.candidate = next;
    return this.displayed;
  }
}
