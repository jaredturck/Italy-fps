// Randomised weapon sound effects. Each bank of MP3s is decoded once into
// WebAudio buffers so playback can overlap cleanly, and each play picks a
// variation at random (never the same one twice in a row) with a slight
// playback-rate wobble, so repeated actions do not sound mechanical. Every
// bank runs through its own gain stage, so each sound type can sit at its
// own level under the music.
type SoundBank = {
  play: () => void;
  setVolume: (value: number) => void;
  dispose: () => void;
};

function createSoundBank(baseUrl: string, files: string[], volume: number): SoundBank {
  let context: AudioContext | undefined;
  let gain: GainNode | undefined;
  let buffers: AudioBuffer[] = [];
  let lastIndex = -1;
  let disposed = false;

  try {
    context = new AudioContext();
  } catch {
    context = undefined;
  }

  if (context) {
    const ctx = context;
    gain = ctx.createGain();
    gain.gain.value = volume;
    gain.connect(ctx.destination);
    Promise.all(files.map(async (file) => {
      try {
        const response = await fetch(`${baseUrl}${file}`);
        if (!response.ok) return undefined;
        return await ctx.decodeAudioData(await response.arrayBuffer());
      } catch {
        return undefined;
      }
    })).then((loaded) => {
      if (!disposed) buffers = loaded.filter((b): b is AudioBuffer => b !== undefined);
    }).catch(() => undefined);
  }

  return {
    play() {
      if (!context || !buffers.length) return;
      if (context.state === "suspended") void context.resume();
      let index = Math.floor(Math.random() * buffers.length);
      if (buffers.length > 1 && index === lastIndex) index = (index + 1) % buffers.length;
      lastIndex = index;
      const source = context.createBufferSource();
      source.buffer = buffers[index];
      source.playbackRate.value = 0.97 + Math.random() * 0.06;
      source.connect(gain ?? context.destination);
      source.start();
    },
    setVolume(value: number) {
      if (gain && context) gain.gain.setTargetAtTime(Math.max(0, Math.min(1, value)), context.currentTime, 0.01);
    },
    dispose() {
      disposed = true;
      buffers = [];
      if (context) void context.close().catch(() => undefined);
      context = undefined;
    }
  };
}

export type GunAudio = {
  playShot: () => void;
  setVolume: (value: number) => void;
  dispose: () => void;
};

const SHOT_FILES = ["ak47-shot-1.mp3", "ak47-shot-2.mp3", "ak47-shot-3.mp3", "ak47-shot-4.mp3"];

export function createGunAudio(baseUrl: string, volume = 0.35): GunAudio {
  const bank = createSoundBank(baseUrl, SHOT_FILES, volume);
  return { playShot: bank.play, setVolume: bank.setVolume, dispose: bank.dispose };
}

export type SwapAudio = {
  playSwap: () => void;
  setVolume: (value: number) => void;
  dispose: () => void;
};

export type BmgAudio = {
  playShot: () => void;
  setVolume: (value: number) => void;
  dispose: () => void;
};

const BMG_FILES = ["bmg-shot-1.mp3", "bmg-shot-2.mp3", "bmg-shot-3.mp3", "bmg-shot-4.mp3"];

export function createBmgAudio(baseUrl: string, volume = 0.5): BmgAudio {
  const bank = createSoundBank(baseUrl, BMG_FILES, volume);
  return { playShot: bank.play, setVolume: bank.setVolume, dispose: bank.dispose };
}

const SWAP_FILES = ["weapon-swap-1.mp3", "weapon-swap-2.mp3"];

export function createSwapAudio(baseUrl: string, volume = 0.5): SwapAudio {
  const bank = createSoundBank(baseUrl, SWAP_FILES, volume);
  return { playSwap: bank.play, setVolume: bank.setVolume, dispose: bank.dispose };
}
