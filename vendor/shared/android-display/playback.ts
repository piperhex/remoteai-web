const SAMPLE_RATE = 48_000;
const MAX_LEAD = 0.14;

/** Each mounted canvas owns its own audio graph. Never change the phone's global volume. */
export class Playback {
  private context?: AudioContext;
  private gain?: GainNode;
  private next = 0;
  private failed = false;

  constructor(private volume: number, private readonly unavailable: () => void) {}

  set(volume: number) {
    this.volume = volume;
    if (this.gain) this.gain.gain.value = volume;
    if (volume && this.context?.state === 'suspended') void this.context.resume().catch(this.disable);
  }

  private disable = () => {
    this.failed = true;
    this.unavailable();
    this.close();
  };

  private initialize() {
    const context = new AudioContext({ latencyHint: 'interactive', sampleRate: SAMPLE_RATE });
    this.context = context;
    this.gain = context.createGain();
    this.gain.connect(context.destination);
    this.set(this.volume);
    return context;
  }

  play(data: Uint8Array) {
    if (this.failed || !this.volume || !data.length || data.length % 4 !== 0) return;
    try {
      const context = this.context ?? this.initialize();
      if (!this.gain || context.state !== 'running' || this.next - context.currentTime > MAX_LEAD) return;
      const samples = new DataView(data.buffer, data.byteOffset, data.byteLength);
      const buffer = context.createBuffer(2, data.length / 4, SAMPLE_RATE);
      for (let channel = 0; channel < 2; channel++) {
        const floats = buffer.getChannelData(channel);
        for (let index = 0; index < floats.length; index++) {
          floats[index] = samples.getInt16(index * 4 + channel * 2, true) / 32768;
        }
      }
      const player = context.createBufferSource();
      player.buffer = buffer;
      player.connect(this.gain);
      const start = Math.max(context.currentTime + 0.01, this.next);
      player.start(start);
      this.next = start + buffer.duration;
    } catch { this.disable(); }
  }

  close() {
    this.gain?.disconnect();
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = undefined;
    this.gain = undefined;
  }
}
