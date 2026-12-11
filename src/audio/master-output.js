export const MASTER_GAIN = 1.8;

const LIMITER_KNEE = 0.9375;
const LIMITER_RANGE = 1 - LIMITER_KNEE;
const LIMITER_CURVE = Float32Array.from({ length: 1025 }, (_, index) => {
  const sample = index / 512 - 1;
  const excess = Math.max(0, Math.abs(sample) - LIMITER_KNEE);
  // Unity gain below the knee, tapering to a flat ceiling at ±0.96875.
  return sample - Math.sign(sample) * excess ** 2 / (2 * LIMITER_RANGE);
});

const volumeStages = new Map();
let volume = 100;

export function setOutputVolume(percent) {
  if (!Number.isFinite(percent)) return;
  volume = Math.max(0, Math.min(400, percent));
  for (const [stage, context] of volumeStages) {
    stage.gain.setTargetAtTime(volume / 100, context.currentTime, 0.015);
  }
}

export function createOutputLimiter(context) {
  const stage = context.createGain();
  stage.gain.setValueAtTime(volume / 100, context.currentTime);
  const limiter = context.createWaveShaper();
  limiter.curve = LIMITER_CURVE;
  stage.connect(limiter);
  limiter.connect(context.destination);
  volumeStages.set(stage, context);
  context.addEventListener?.('statechange', () => {
    if (context.state === 'closed') volumeStages.delete(stage);
  });
  return stage;
}

export function createMasterOutput(context) {
  const master = context.createGain();
  master.gain.setValueAtTime(0, context.currentTime);
  master.connect(createOutputLimiter(context));
  return master;
}
