const ALLOWED_SET_TYPES = new Set(['Warm-up','Working','Back-off','Drop','Failure','AMRAP']);

export function normalizeWorkoutSetEdit(input = {}) {
  const weight = Number(input.weight);
  const reps = Number(input.reps);
  const rpe = input.rpe === '' || input.rpe === null || input.rpe === undefined ? null : Number(input.rpe);
  const setType = String(input.setType || 'Working');

  if (!Number.isFinite(weight) || weight < 0 || weight > 2000) {
    throw new TypeError('Weight must be between 0 and 2000 kg.');
  }
  if (!Number.isInteger(reps) || reps < 0 || reps > 1000) {
    throw new TypeError('Reps must be a whole number between 0 and 1000.');
  }
  if (typeof input.completed !== 'boolean') {
    throw new TypeError('Set completion must be true or false.');
  }
  if (input.completed && reps < 1) {
    throw new TypeError('A completed set must have at least one rep.');
  }
  if (rpe !== null && (!Number.isFinite(rpe) || rpe < 1 || rpe > 10)) {
    throw new TypeError('RPE must be between 1 and 10.');
  }
  if (!ALLOWED_SET_TYPES.has(setType)) {
    throw new TypeError('Choose a valid set type.');
  }

  return { setType, weight, reps, rpe, completed: input.completed };
}
