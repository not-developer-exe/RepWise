export function getNextSessionTarget(latest) {
  if (!latest) return null;
  const weightKg = Number(latest.weight);
  const reps = Number(latest.reps);
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(reps) || reps <= 0) return null;

  const roundedWeight = Math.round(weightKg * 10) / 10;
  if (reps >= 12) {
    return {
      type: 'load',
      weightKg: roundedWeight,
      targetReps: 8,
      title: `Smallest increase above ${roundedWeight} kg`,
      guidance: 'You reached 12 reps. Use the smallest available increase and work back up from 8 clean reps.',
    };
  }

  const targetReps = Math.min(12, Math.floor(reps) + 1);
  return {
    type: 'reps',
    weightKg: roundedWeight,
    targetReps,
    title: `${roundedWeight} kg × ${targetReps} reps`,
    guidance: 'Keep the same load and aim for one additional clean rep. Stop if form breaks down.',
  };
}
