function WorkoutProgression({ workouts }) {
  const names = useMemo(() => [...new Set((workouts || []).flatMap((workout) => (workout.exercises || []).filter((exercise) => exercise.trackingMode !== 'cardio').map((exercise) => exercise.name).filter(Boolean)))].sort(), [workouts]);
  const [selected, setSelected] = useState('');
  const name = selected && names.includes(selected) ? selected : names[0] || '';
  const records = useMemo(() => {
    if (!name) return [];
    return [...(workouts || [])].sort((a, b) => new Date(a.date) - new Date(b.date)).map((workout) => {
      const exercise = (workout.exercises || []).find((item) => item.trackingMode !== 'cardio' && String(item.name).toLowerCase() === name.toLowerCase());
      if (!exercise) return null;
      const sets = (exercise.sets || []).filter((set) => set.completed === true && Number(set.weight) > 0 && Number(set.reps) > 0);
      if (!sets.length) return null;
      const best = sets.reduce((a, b) => Number(b.weight) * (1 + Number(b.reps) / 30) > Number(a.weight) * (1 + Number(a.reps) / 30) ? b : a);
      return { date: workout.date, weight: Number(best.weight), reps: Number(best.reps), estimated: Number(best.weight) * (1 + Number(best.reps) / 30) };
    }).filter(Boolean).slice(-6);
  }, [workouts, name]);
  const latest = records[records.length - 1] || null;
  const previous = records[records.length - 2] || null;
  const change = latest && previous ? latest.estimated - previous.estimated : null;
  const max = Math.max(1, ...records.map((record) => record.estimated));
  const nextTarget = latest ? getNextSessionTarget(latest) : null;

  return <section className="panel progression-panel">
    <div className="panel-head"><div><div className="eyebrow muted">PROGRESSIVE OVERLOAD</div><h3>Workout progression</h3></div><span className="status-pill">{records.length ? 'TRACKING' : 'NEEDS DATA'}</span></div>
    {names.length ? <>
      <div className="progression-controls"><Field label="Exercise"><select value={name} onChange={(event) => setSelected(event.target.value)}>{names.map((item) => <option key={item}>{item}</option>)}</select></Field></div>
      {latest ? <>
        <div className="progression-metrics">
          <div><span>Latest best set</span><strong>{latest.weight} kg × {latest.reps}</strong></div>
          <div><span>Estimated 1RM</span><strong>{latest.estimated.toFixed(1)} kg</strong></div>
          <div><span>Change vs last session</span><strong className={change === null ? '' : change >= 0 ? 'positive' : 'negative'}>{change === null ? 'First entry' : (change > 0 ? '+' : '') + change.toFixed(1) + ' kg'}</strong></div>
        </div>
        {nextTarget && <div className="progression-next-target">
          <div><div className="eyebrow muted">NEXT SESSION TARGET</div><strong>{nextTarget.title}</strong></div>
          <p>{nextTarget.guidance}</p>
          <small>Suggestion only. Prioritise controlled technique and recovery; do not force an increase.</small>
        </div>}
        <div className="progression-chart" role="img" aria-label="Estimated one-rep-max trend for the last six logged sessions">
          {records.map((record, index) => <div className="progression-bar-column" key={String(record.date) + index}>
            <strong>{record.estimated.toFixed(1)}</strong>
            <div className="progression-bar-track"><div className="progression-bar-fill" style={{ height: Math.max(8, record.estimated / max * 100) + '%' }}/></div>
            <small>{new Date(record.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small>
          </div>)}
        </div>
        <p className="progression-note">Estimated 1RM uses the Epley formula from your best completed set. It is a trend estimate, not a tested max.</p>
      </> : <p className="muted-copy">Mark a strength set as Done and add weight and reps. Your first progression point will appear here.</p>}
    </> : <p className="muted-copy">Your strength exercise history will appear here. Cardio is tracked separately by time and calories.</p>}
  </section>;
}
