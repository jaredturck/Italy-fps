import type { MeleeKind } from "../simulation/melee.ts";

// Procedural sound effects for the throwables and the knife, all
// synthesised with WebAudio — no audio files to load. A pin pull, a
// lever release, a muffled bounce, a bang, a sizzle, a whoosh and a
// stab, each built from noise bursts and tones with shaped envelopes,
// running through a compressor so the loud ones stay controlled.
export type ItemAudio = {
  playPinPull: () => void;
  playSmokeRelease: () => void;
  playBounce: (distance: number, impact: number) => void;
  playFlashBang: (distance: number) => void;
  playSmokeBloom: (distance: number) => void;
  playKnifeSwing: (kind: MeleeKind) => void;
  playKnifeHit: () => void;
  dispose: () => void;
};

export function createItemAudio(): ItemAudio {
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let noiseData: AudioBuffer | undefined;
  let disposed = false;

  function ensure(): AudioContext | undefined {
    if (disposed) return undefined;
    if (!context) {
      try { context = new AudioContext(); } catch { return undefined; }
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.ratio.value = 8;
      compressor.connect(context.destination);
      master = context.createGain();
      master.gain.value = 0.9;
      master.connect(compressor);
      noiseData = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = noiseData.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (context.state === "suspended") void context.resume();
    return context;
  }

  function noise(at: number, duration: number, peak: number, filterType: BiquadFilterType, from: number, to?: number, q = 1, attack = 0.004) {
    const ctx = ensure();
    if (!ctx || !master || !noiseData) return;
    const start = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    source.buffer = noiseData;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, start);
    if (to !== undefined) filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
    source.stop(start + duration + 0.05);
  }

  function tone(at: number, duration: number, peak: number, type: OscillatorType, from: number, to?: number, attack = 0.003) {
    const ctx = ensure();
    if (!ctx || !master) return;
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    if (to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  const distanceScale = (distance: number, reach: number) => Math.min(1, reach / Math.max(1, distance));

  return {
    // The flashbang's pin: two small metallic clicks and the faint ring
    // of the pull ring springing free.
    playPinPull() {
      tone(0, 0.03, 0.10, "square", 1900, 900);
      noise(0.005, 0.02, 0.08, "highpass", 4000);
      tone(0.07, 0.03, 0.09, "square", 1600, 800);
      tone(0.07, 0.22, 0.035, "triangle", 3400, 3100);
    },
    // The smoke has no pin: a soft lever click and a short puff of air
    // as it comes free.
    playSmokeRelease() {
      noise(0, 0.045, 0.12, "lowpass", 1100);
      tone(0, 0.05, 0.06, "sine", 300, 140);
      noise(0.03, 0.16, 0.05, "bandpass", 850, 480, 1.2);
    },
    // A muffled impact: a low thud and a dull tap, louder the harder
    // the hit and the closer it lands.
    playBounce(distance, impact) {
      const volume = Math.min(1, impact / 9) * distanceScale(distance, 7);
      if (volume < 0.02) return;
      tone(0, 0.09, 0.22 * volume, "sine", 170, 65);
      noise(0, 0.05, 0.10 * volume, "lowpass", 520);
    },
    // The flashbang's bang: a sharp crack over a low boom, still
    // clearly audible across the map but fading with distance.
    playFlashBang(distance) {
      const volume = Math.max(0.06, distanceScale(distance, 16));
      noise(0, 0.10, 0.85 * volume, "highpass", 900);
      noise(0, 0.30, 0.60 * volume, "lowpass", 5200, 220);
      tone(0, 0.32, 0.65 * volume, "sine", 130, 38);
    },
    // The smoke blooming: a soft pop, then a long quiet sizzle as the
    // cloud pours out.
    playSmokeBloom(distance) {
      const volume = Math.max(0.03, distanceScale(distance, 10));
      noise(0, 0.07, 0.16 * volume, "lowpass", 700);
      noise(0.02, 1.5, 0.075 * volume, "highpass", 3200, undefined, 0.8, 0.3);
    },
    // The knife swing: a short whoosh of air, lower and longer for the
    // heavy overarm stab.
    playKnifeSwing(kind) {
      if (kind === "heavy") noise(0, 0.19, 0.13, "bandpass", 320, 1050, 1.6);
      else noise(0, 0.11, 0.09, "bandpass", 520, 1650, 1.6);
    },
    // A stab connecting: a bright metallic tick over a soft, short thud.
    playKnifeHit() {
      tone(0, 0.055, 0.11, "triangle", 2350, 1350);
      noise(0, 0.03, 0.07, "highpass", 2600);
      tone(0, 0.07, 0.10, "sine", 210, 85);
    },
    dispose() {
      disposed = true;
      if (context) void context.close().catch(() => undefined);
      context = undefined;
    }
  };
}
