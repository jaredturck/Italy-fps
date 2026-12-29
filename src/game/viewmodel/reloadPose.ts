export type ReloadPose = {
  dip: number;
  travel: number;
};

const smooth = (a: number, b: number, value: number): number => {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The magazine travels out of frame before the replacement enters.
export function reloadPose(progress: number | null): ReloadPose {
  if (progress == null) return { dip: 0, travel: 0 };
  const p = Math.max(0, Math.min(1, progress));
  return {
    dip: smooth(0, 0.18, p) * (1 - smooth(0.82, 1, p)),
    travel: p < 0.5 ? smooth(0, 0.43, p) : 1 - smooth(0.57, 1, p)
  };
}
