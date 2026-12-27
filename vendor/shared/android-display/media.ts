import type { AndroidClient, Binding, Codec, Session, Size } from './protocol';
import { Playback } from './playback';
import { FrameRate } from './frameRate';

const HEADER_BYTES = 17;
const MAX_BYTES = 16 * 1024 * 1024;
const KEY = 1;
const DELTA = 2;
const AUDIO = 3;
const NO_AUDIO = 4;
const QUEUE_LIMIT = 6;
const DEQUEUE_TIMEOUT = 200;
const RECOVERY_DELAY = 1800;

export interface Packet extends Size {
  kind: number; time: number; data: Uint8Array;
}

export class Packets {
  private tail = new Uint8Array();

  /** Batch boundaries are independent of frame boundaries, including in a multi-megabyte IDR. */
  receive(batch: Uint8Array, handle: (packet: Packet) => void) {
    if (!batch.length) throw new Error('client.androidDisplay.disconnected');
    if (batch[0]) this.tail = new Uint8Array();
    let bytes = batch.subarray(1);
    if (this.tail.length) {
      const merged = new Uint8Array(this.tail.length + bytes.length);
      merged.set(this.tail);
      merged.set(bytes, this.tail.length);
      bytes = merged;
    }
    while (bytes.length >= HEADER_BYTES) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, HEADER_BYTES);
      const size = view.getUint32(1);
      if (size > MAX_BYTES) throw new Error('client.androidDisplay.disconnected');
      if (bytes.length < HEADER_BYTES + size) break;
      handle({ kind: bytes[0], width: view.getUint16(5), height: view.getUint16(7),
        time: Number(view.getBigUint64(9)), data: bytes.subarray(HEADER_BYTES, HEADER_BYTES + size) });
      bytes = bytes.subarray(HEADER_BYTES + size);
    }
    this.tail = bytes.slice();
  }
}

export async function supportedCodec(): Promise<Codec> {
  if (typeof VideoDecoder !== 'undefined') {
    for (const codec of ['avc1.42E01F', 'vp8']) {
      const support = await VideoDecoder.isConfigSupported({ codec }).catch(() => undefined);
      if (support?.supported) return codec === 'vp8' ? 'vp8' : 'h264';
    }
  }
  throw new Error('client.androidDisplay.decoder');
}

/** Annex B includes SPS/PPS in each key frame. Advertise the actual profile, compatibility and level. */
export function codecName(codec: Codec, data: Uint8Array) {
  if (codec === 'vp8') return 'vp8';
  for (let i = 2; i + 4 < data.length; i++) {
    if (data[i - 2] || data[i - 1] || data[i] !== 1 || (data[i + 1] & 31) !== 7) continue;
    const profile = [...data.subarray(i + 2, i + 5)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    return 'avc1.' + profile;
  }
  throw new Error('client.androidDisplay.decoder');
}

export interface Metrics extends Size { fps: number; rate: string }
// A delayed response to an earlier A → B → A switch must never steal the newer A binding.
// Serialize acquisitions per session, including across page unmounts. Other tabs stay independent.
const acquiring = new Map<string, Promise<unknown>>();

interface Renderer {
  canvas: HTMLCanvasElement;
  client: AndroidClient;
  session: Session;
  volume: number;
  ready: (size: Size) => void;
  stats: (metrics: Metrics) => void;
  error: (error: unknown) => void;
  audioOff: () => void;
  bound: (target: Binding) => void;
}

export class VideoView {
  private readonly packets = new Packets();
  private readonly context: CanvasRenderingContext2D;
  private readonly audio: Playback;
  private binding?: Binding;
  private decoder?: VideoDecoder;
  private resumeBatch?: () => void;
  private layout = '';
  private drawn = false;
  private stopped = false;
  private paused = false;
  private timer = 0;
  private watchdog = 0;
  private retries = 0;
  private readonly frameRate = new FrameRate();
  private frames = 0;
  private bytes = 0;

  constructor(private readonly host: Renderer) {
    const context = host.canvas.getContext('2d', { alpha: false });
    if (!context || typeof VideoDecoder === 'undefined') throw new Error('client.androidDisplay.decoder');
    this.context = context;
    this.audio = new Playback(host.volume, host.audioOff);
  }

  setVolume(volume: number) { this.audio.set(volume); }

  private meter() {
    window.clearInterval(this.timer);
    this.frameRate.reset();
    this.frames = this.bytes = 0;
    let previous = performance.now();
    this.timer = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - previous;
      previous = now;
      const { width, height } = this.host.canvas;
      this.host.stats({ width, height, fps: this.frameRate.sample(this.frames, elapsed),
        rate: (this.bytes * 8 / elapsed / 1000).toFixed(2) });
      this.frames = this.bytes = 0;
    }, 1000);
  }

  async start() {
    const { client, session } = this.host;
    try {
      const pending = acquiring.get(session.id);
      const attach = Promise.resolve(pending).catch(() => undefined).then(() => {
        if (this.stopped) return;
        return client.call({ action: 'attach', id: session.id, audio: session.app.audio });
      });
      acquiring.set(session.id, attach);
      const result = await attach.finally(() => {
        if (acquiring.get(session.id) === attach) acquiring.delete(session.id);
      });
      if (!result) return;
      const { binding } = result;
      this.binding = { id: session.id, binding };
      if (this.stopped || this.paused) return this.detach();
      this.host.bound(this.binding);
      this.meter();
      this.waitForKey();
      let sequence = 0;
      while (!this.stopped && !this.paused) {
        const batch = await client.read({ ...this.binding, sequence: ++sequence });
        if (this.stopped || this.paused) return;
        if (batch[0]) {
          this.dropDecoder();
          this.waitForKey();
        }
        await this.consume(batch);
      }
    } catch (error) {
      this.fail(error);
    }
  }

  private waitForKey() {
    window.clearTimeout(this.watchdog);
    this.watchdog = window.setTimeout(() => this.recover(), RECOVERY_DELAY);
  }

  private recover() {
    if (this.stopped || this.paused || !this.binding) return;
    this.dropDecoder();
    if (++this.retries > 3) return this.fail(new Error('client.androidDisplay.decoder'));
    this.waitForKey();
    void this.host.client.call({ action: 'reset', ...this.binding }).catch(error => this.fail(error));
  }

  private async consume(batch: Uint8Array) {
    const packets: Packet[] = [];
    this.packets.receive(batch, packet => packets.push(packet));
    for (const packet of packets) {
      const video = packet.kind === KEY || packet.kind === DELTA;
      if (video && this.decoder && this.decoder.decodeQueueSize >= QUEUE_LIMIT) {
        await this.waitForSlot(this.decoder);
      }
      if (this.paused || this.stopped) return;
      this.receive(packet);
    }
  }

  /** Bursts can fill the queue before the browser has had a chance to output the key.
   * Hold only the current batch, without reading ahead or breaking the dependency chain. */
  private waitForSlot(decoder: VideoDecoder) {
    return new Promise<void>(resolve => {
      const resume = () => {
        window.clearTimeout(timer);
        decoder.ondequeue = null;
        this.resumeBatch = undefined;
        resolve();
      };
      const timer = window.setTimeout(resume, DEQUEUE_TIMEOUT);
      this.resumeBatch = resume;
      decoder.ondequeue = resume;
    });
  }

  private receive(packet: Packet) {
    if (this.stopped) return;
    if (packet.kind === NO_AUDIO) return this.host.audioOff();
    if (packet.kind === AUDIO) return this.audio.play(packet.data);
    const key = packet.kind === KEY;
    if (!key && packet.kind !== DELTA) return;
    if (key) this.configure(packet);
    this.bytes += packet.data.byteLength;
    if (!this.decoder) return;
    if (this.decoder.decodeQueueSize >= QUEUE_LIMIT) return this.recover();
    const chunk = new EncodedVideoChunk({ data: packet.data, timestamp: packet.time, type: key ? 'key' : 'delta' });
    this.decoder.decode(chunk);
  }

  private configure(packet: Packet) {
    const codec = codecName(this.host.session.config.codec, packet.data);
    const layout = [codec, packet.width, packet.height].join('/');
    if (this.decoder && layout === this.layout) return;
    this.dropDecoder();
    this.layout = layout;
    const decoder = new VideoDecoder({
      output: frame => {
        try {
          if (this.decoder === decoder && !this.stopped && !this.paused) this.draw(frame);
        } finally { frame.close(); }
      },
      error: () => { if (this.decoder === decoder) this.recover(); },
    });
    this.decoder = decoder;
    decoder.configure({ codec, codedWidth: packet.width, codedHeight: packet.height, optimizeForLatency: true });
  }

  private draw(frame: VideoFrame) {
    const { canvas } = this.host;
    const width = frame.displayWidth;
    const height = frame.displayHeight;
    const changed = !this.drawn || canvas.width !== width || canvas.height !== height;
    if (changed) { canvas.width = width; canvas.height = height; }
    this.context.drawImage(frame, 0, 0);
    if (changed) this.host.ready({ width, height });
    this.drawn = true;
    this.frames++;
    this.retries = 0;
    window.clearTimeout(this.watchdog);
  }

  private dropDecoder() {
    this.resumeBatch?.();
    if (!this.decoder) return;
    // Do not mix a partial sample from the old layout with a new decoder's frames.
    if (!this.stopped && !this.paused) this.meter();
    if (this.decoder.state !== 'closed') this.decoder.close();
    this.decoder = undefined;
  }

  private fail(error: unknown) {
    if (this.stopped || this.paused) return;
    this.stop();
    this.host.error(error);
  }

  private detach() {
    if (!this.binding) return;
    // A disconnected transport cannot be notified. The host also expires its viewer lease.
    void this.host.client.call({ action: 'detach', ...this.binding }).catch(() => undefined);
    this.binding = undefined;
  }

  /** Preserve the last painted canvas until the other WebView acknowledges a frame. */
  suspend() {
    this.paused = true;
    this.resumeBatch?.();
    window.clearInterval(this.timer);
    window.clearTimeout(this.watchdog);
    this.audio.close();
    this.detach();
  }

  stop() {
    this.stopped = true;
    window.clearInterval(this.timer);
    window.clearTimeout(this.watchdog);
    this.audio.close();
    this.dropDecoder();
    this.detach();
  }
}
