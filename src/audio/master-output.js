export const MASTER_GAIN = 0.72;

const LIMITER_KNEE = 0.75;
const LIMITER_RANGE = 1 - LIMITER_KNEE;
const LIMITER_CURVE = Float32Array.from({ length: 1025 }, (_, index) => {
  const sample = index / 512 - 1;
  const excess = Math.max(0, Math.abs(sample) - LIMITER_KNEE);
  // Unity gain below the knee, tapering to a flat ceiling at ±0.875.
  return sample - Math.sign(sample) * excess ** 2 / (2 * LIMITER_RANGE);
});

export function createOutputLimiter(context) {
  const limiter = context.createWaveShaper();
  limiter.curve = LIMITER_CURVE;
  limiter.connect(context.destination);
  return limiter;
}

export function createMasterOutput(context) {
  const master = context.createGain();
  master.gain.setValueAtTime(0, context.currentTime);
  master.connect(createOutputLimiter(context));
  return master;
}
