// Looping background music for the map: an Italian piazza piece
// (mandolin, classical guitar, accordion, fountain water and distant
// bells) generated for the game and crossfaded at the ends so it
// loops without a seam. It starts on the first click into the canvas,
// because browsers will not let audio play before the player has
// interacted with the page.
let audio: HTMLAudioElement | null = null;

export function startBackgroundMusic(url: string): void {
  if (!audio) {
    audio = new Audio(url);
    audio.loop = true;
    audio.volume = 0.32;
    audio.preload = "auto";
  }
  if (audio.paused) void audio.play().catch(() => {});
}

export function stopBackgroundMusic(): void {
  audio?.pause();
  audio = null;
}
