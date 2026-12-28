import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createBrotliDecompress } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { execFileSync } from 'node:child_process';

const files = [
  ['build-src/App.jsx.br', 'src/App.jsx'],
  ['build-src/main.jsx.br', 'src/main.jsx'],
  ['build-src/styles.css.br', 'src/styles.css'],
  ['build-src/server-app.js.br', 'server/app.js'],
];
for (const [source, destination] of files) {
  await mkdir(destination.split('/').slice(0, -1).join('/') || '.', { recursive: true });
  await pipeline(createReadStream(source), createBrotliDecompress(), createWriteStream(destination));
}

// JARVIS_WORKOUT_COMPLETION_FIX: new sets start pending; Done marks them complete.
const workoutAppPath = 'src/App.jsx';
let workoutAppSource = await readFile(workoutAppPath, 'utf8');
if (!workoutAppSource.includes('JARVIS_WORKOUT_COMPLETION_FIX')) {
  const oldMakeSet = "const makeSet = (weight = 0, reps = 10, setType = 'Working') => ({ setType, weight: Number(weight) || 0, reps: Number(reps) || 0, rpe: '', completed: true });";
  const newMakeSet = "const makeSet = (weight = 0, reps = 10, setType = 'Working') => ({ setType, weight: Number(weight) || 0, reps: Number(reps) || 0, rpe: '', completed: false }); // JARVIS_WORKOUT_COMPLETION_FIX";
  if (!workoutAppSource.includes(oldMakeSet)) throw new Error('Could not find the default workout set factory.');
  workoutAppSource = workoutAppSource.replace(oldMakeSet, newMakeSet);

  const oldDraftRestore = "const [restoredDraft] = useState(() => { try { return JSON.parse(localStorage.getItem(draftKey) || 'null'); } catch { return null; } });";
  const newDraftRestore = `const [restoredDraft] = useState(() => {
    try {
      const storedDraft = JSON.parse(localStorage.getItem(draftKey) || 'null');
      if (!storedDraft || storedDraft.completionVersion === 2) return storedDraft;
      // Older drafts treated every new set as complete by default. Migrate those
      // drafts to pending so users deliberately mark each finished set as Done.
      const migratedDraft = {
        ...storedDraft,
        completionVersion: 2,
        exercises: Array.isArray(storedDraft.exercises)
          ? storedDraft.exercises.map((item) => ({
              ...item,
              sets: Array.isArray(item.sets)
                ? item.sets.map((set) => ({ ...set, completed: false }))
                : []
            }))
          : []
      };
      localStorage.setItem(draftKey, JSON.stringify(migratedDraft));
      return migratedDraft;
    } catch { return null; }
  });`;
  if (!workoutAppSource.includes(oldDraftRestore)) throw new Error('Could not find workout draft restoration.');
  workoutAppSource = workoutAppSource.replace(oldDraftRestore, newDraftRestore);

  const oldDraftSave = "localStorage.setItem(draftKey, JSON.stringify({ title, type, duration, intensity, energy, notes, exercise, exercises, savedAt: new Date().toISOString() }));";
  const newDraftSave = "localStorage.setItem(draftKey, JSON.stringify({ completionVersion: 2, title, type, duration, intensity, energy, notes, exercise, exercises, savedAt: new Date().toISOString() }));";
  if (!workoutAppSource.includes(oldDraftSave)) throw new Error('Could not find workout draft autosave.');
  workoutAppSource = workoutAppSource.replace(oldDraftSave, newDraftSave);

  const oldDoneLabel = "{set.completed ? 'Done' : 'Skip'}";
  const newDoneLabel = "{set.completed ? 'Done' : 'Mark done'}";
  if (!workoutAppSource.includes(oldDoneLabel)) throw new Error('Could not find workout completion button label.');
  workoutAppSource = workoutAppSource.replace(oldDoneLabel, newDoneLabel);

  workoutAppSource = workoutAppSource.replace(
    "completed: Boolean(set.completed)",
    "completed: set.completed === true"
  );
  await writeFile(workoutAppPath, workoutAppSource, 'utf8');
}

const serverPath = 'server/app.js';
let serverSource = await readFile(serverPath, 'utf8');
if (!serverSource.includes('JARVIS_WORKOUT_COMPLETION_FIX')) {
  const oldSchemaDefault = "completed: { type: Boolean, default: true }";
  if (!serverSource.includes(oldSchemaDefault)) throw new Error('Could not find workout set schema completion default.');
  serverSource = serverSource.replace(oldSchemaDefault, "completed: { type: Boolean, default: false }");

  const oldApiDefault = "completed: set.completed !== false";
  if (!serverSource.includes(oldApiDefault)) throw new Error('Could not find workout API completion mapping.');
  serverSource = serverSource.replace(oldApiDefault, "completed: set.completed === true");

  serverSource = serverSource.replace(
    "const setSchema = new mongoose.Schema(",
    "// JARVIS_WORKOUT_COMPLETION_FIX: incomplete until explicitly marked Done.\nconst setSchema = new mongoose.Schema("
  );
  await writeFile(serverPath, serverSource, 'utf8');
}

if (!serverSource.includes('JARVIS_PUSH_DELIVERY_FIX')) {
  const subscribeResponse = "  res.status(201).json({ enabled: true, id: saved._id });";
  const subscribeWithTest = `  // JARVIS_PUSH_DELIVERY_FIX: confirm that this device can receive OS notifications.
  try {
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
      webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
      await webpush.sendNotification(
        { endpoint: saved.endpoint, keys: saved.keys, expirationTime: saved.expirationTime || null },
        JSON.stringify({
          title: 'JARVIS notifications enabled',
          body: 'Background alerts are ready on this device.',
          tag: 'jarvis-push-setup-test',
          url: '/?tab=reminders'
        }),
        { TTL: 60, urgency: 'high' }
      );
    }
  } catch (error) {
    console.error('JARVIS push setup test failed:', error.statusCode || 'unknown', error.body || error.message);
  }
  res.status(201).json({ enabled: true, id: saved._id });`;
  if (!serverSource.includes(subscribeResponse)) throw new Error('Could not find the push subscription response marker.');
  serverSource = serverSource.replace(subscribeResponse, subscribeWithTest);

  const dispatchOptions = '}, payload, { TTL: 3600 });';
  if (!serverSource.includes(dispatchOptions)) throw new Error('Could not find the scheduled push send options.');
  serverSource = serverSource.replace(dispatchOptions, '}, payload, { TTL: 3600, urgency: \'high\' });');

  const catchMarker = `      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {`;
  const catchWithLog = `      } catch (error) {
        console.error('JARVIS scheduled push delivery failed:', error.statusCode || 'unknown', error.body || error.message);
        if (error.statusCode === 404 || error.statusCode === 410) {`;
  if (!serverSource.includes(catchMarker)) throw new Error('Could not find the scheduled push error handler.');
  serverSource = serverSource.replace(catchMarker, catchWithLog);

  await writeFile(serverPath, serverSource, 'utf8');
  console.log('Applied JARVIS push delivery fix.');
}

// JARVIS_MULTI_USER_AUTH: preserve first-run owner setup; later accounts need an invite.
if (!serverSource.includes('JARVIS_MULTI_USER_AUTH')) {
  const importMarker = "import * as webpush from 'web-push';";
  if (!serverSource.includes(importMarker)) throw new Error('Missing server crypto import marker.');
  serverSource = serverSource.replace(importMarker, importMarker + "\nimport { timingSafeEqual } from 'node:crypto';");

  const registerStart = serverSource.indexOf("app.post('/api/auth/register'");
  const setupStart = serverSource.indexOf("app.get('/api/auth/setup-status'", registerStart);
  if (registerStart < 0 || setupStart < 0) throw new Error('Could not locate authentication registration routes.');

  const registerRoute = [
    "// JARVIS_MULTI_USER_AUTH",
    "function inviteCodeMatches(provided, expected) {",
    "  const candidate = Buffer.from(String(provided || '').trim());",
    "  const configured = Buffer.from(String(expected || '').trim());",
    "  return configured.length >= 24 && candidate.length === configured.length && timingSafeEqual(candidate, configured);",
    "}",
    "app.post('/api/auth/register', async (req, res) => {",
    "  try {",
    "    const setupRequired = (await User.countDocuments()) === 0;",
    "    const { name, email, password, registrationCode } = req.body || {};",
    "    const normalizedName = String(name || '').trim();",
    "    const normalizedEmail = String(email || '').trim().toLowerCase();",
    "    const passwordValue = String(password || '');",
    "    if (!normalizedName || normalizedName.length > 60 || !/^\\S+@\\S+\\.\\S+$/.test(normalizedEmail) || passwordValue.length < 10 || passwordValue.length > 128) {",
    "      return res.status(400).json({ message: 'Enter your name, a valid email and a password between 10 and 128 characters.' });",
    "    }",
    "    if (setupRequired) {",
    "      const ownerEmail = String(process.env.OWNER_EMAIL || '').trim().toLowerCase();",
    "      if (!ownerEmail) return res.status(503).json({ message: 'Owner registration is not configured.' });",
    "      if (normalizedEmail !== ownerEmail) return res.status(403).json({ message: 'This is a private account. Use the owner email to complete setup.' });",
    "    } else {",
    "      const expectedInviteCode = String(process.env.REGISTRATION_INVITE_CODE || '');",
    "      if (!expectedInviteCode) return res.status(503).json({ message: 'Additional account registration is currently disabled.' });",
    "      if (!inviteCodeMatches(registrationCode, expectedInviteCode)) return res.status(403).json({ message: 'The family invitation code is incorrect.' });",
    "    }",
    "    const user = await User.create({ name: normalizedName, email: normalizedEmail, passwordHash: await bcrypt.hash(passwordValue, 12) });",
    "    res.status(201).json({ token: tokenFor(user), user: publicUser(user) });",
    "  } catch (error) {",
    "    res.status(error.code === 11000 ? 409 : 500).json({ message: error.code === 11000 ? 'An account with that email already exists.' : 'Could not create your account.' });",
    "  }",
    "});",
    ""
  ].join("\n");
  serverSource = serverSource.slice(0, registerStart) + registerRoute + serverSource.slice(setupStart);

  const oldStatus = "app.get('/api/auth/setup-status', async (_req, res) => res.json({ setupRequired: (await User.countDocuments()) === 0 }));";
  const newStatus = "app.get('/api/auth/setup-status', async (_req, res) => { const setupRequired = (await User.countDocuments()) === 0; res.json({ setupRequired, registrationEnabled: Boolean(process.env.REGISTRATION_INVITE_CODE) }); });";
  if (!serverSource.includes(oldStatus)) throw new Error('Could not find setup-status response to update.');
  serverSource = serverSource.replace(oldStatus, newStatus);

  const claimFilter = "_id: reminder._id, enabled: true, lastSentLocalDate:";
  if (!serverSource.includes(claimFilter)) throw new Error('Could not locate reminder dispatch claim filter.');
  serverSource = serverSource.replace(claimFilter, "_id: reminder._id, user: reminder.user, enabled: true, lastSentLocalDate:");
  const reminderUpdate = "Reminder.updateOne({ _id: reminder._id },";
  const reminderUpdateCount = serverSource.split(reminderUpdate).length - 1;
  if (reminderUpdateCount < 2) throw new Error('Could not locate all reminder dispatch updates.');
  serverSource = serverSource.replaceAll(reminderUpdate, "Reminder.updateOne({ _id: reminder._id, user: reminder.user },");
  const staleSubscription = "PushSubscription.deleteOne({ _id: subscription._id });";
  if (!serverSource.includes(staleSubscription)) throw new Error('Could not locate expired push subscription cleanup.');
  serverSource = serverSource.replace(staleSubscription, "PushSubscription.deleteOne({ _id: subscription._id, user: reminder.user });");
  await writeFile(serverPath, serverSource, 'utf8');
}

// Show registration only when the backend has a private invitation code configured.
const appPath = 'src/App.jsx';
let appSource = await readFile(appPath, 'utf8');
if (!appSource.includes('JARVIS_MULTI_USER_UI')) {
  const setupState = "  const [setup, setSetup] = useState(false);";
  if (!appSource.includes(setupState)) throw new Error('Could not locate auth setup state in frontend.');
  appSource = appSource.replace(setupState, setupState + "\n  const [registrationEnabled, setRegistrationEnabled] = useState(false);\n  const [inviteCode, setInviteCode] = useState('');");

  const statusEffect = "  useEffect(() => { api('/auth/setup-status').then(x => { setSetup(x.setupRequired); if (x.setupRequired) setMode('register'); }).catch(() => setError('Cannot reach the fitness server. Check the deployment configuration.')); }, []);";
  const nextStatusEffect = [
    "  useEffect(() => {",
    "    api('/auth/setup-status')",
    "      .then((x) => {",
    "        setSetup(x.setupRequired);",
    "        setRegistrationEnabled(Boolean(x.registrationEnabled));",
    "        if (x.setupRequired) setMode('register');",
    "      })",
    "      .catch(() => setError('Cannot reach the fitness server. Check the deployment configuration.'));",
    "  }, []);"
  ].join("\n");
  if (!appSource.includes(statusEffect)) throw new Error('Could not locate auth setup-status effect.');
  appSource = appSource.replace(statusEffect, nextStatusEffect);

  const submitBody = "body: JSON.stringify({ name, email, password })";
  if (!appSource.includes(submitBody)) throw new Error('Could not locate registration request body.');
  appSource = appSource.replace(submitBody, "body: JSON.stringify({ name, email, password, registrationCode: inviteCode })");

  const headingCopy = "<div className=\"eyebrow muted\">{mode === 'register' ? 'PRIVATE ACCOUNT SETUP' : 'WELCOME BACK'}</div><h2>{mode === 'register' ? 'Create your space.' : 'Good to see you.'}</h2><p className=\"muted-copy\">{mode === 'register' ? 'This first account is reserved for the owner.' : 'Sign in to pick up where your last session ended.'}</p>";
  const nextHeadingCopy = "<div className=\"eyebrow muted\">{mode === 'register' ? (setup ? 'OWNER ACCOUNT SETUP' : 'INVITED MEMBER REGISTRATION') : 'WELCOME BACK'}</div><h2>{mode === 'register' ? 'Create your space.' : 'Good to see you.'}</h2><p className=\"muted-copy\">{mode === 'register' ? (setup ? 'Create the owner account to finish setting up JARVIS.' : 'Your workouts, meals, reminders and progress stay private to your account.') : 'Sign in to pick up where your last session ended.'}</p>";
  if (!appSource.includes(headingCopy)) throw new Error('Could not locate auth heading copy.');
  appSource = appSource.replace(headingCopy, nextHeadingCopy);

  const nameField = "{mode === 'register' && <Field label=\"Your name\"><input value={name} onChange={e=>setName(e.target.value)} placeholder=\"Aditya\" autoComplete=\"name\" required/></Field>}";
  const fieldsWithCode = nameField + "\n        {mode === 'register' && !setup && <Field label=\"Family invitation code\"><input value={inviteCode} onChange={e=>setInviteCode(e.target.value)} placeholder=\"Enter your invitation code\" autoComplete=\"off\" minLength={24} required /></Field>}";
  if (!appSource.includes(nameField)) throw new Error('Could not locate registration name field.');
  appSource = appSource.replace(nameField, fieldsWithCode);

  const switchBlock = "{!setup && <div className=\"auth-switch\">{mode === 'login' ? <>Need to set up the owner account? <button onClick={()=>setMode('register')}>Create account</button></> : <>Already have an account? <button onClick={()=>setMode('login')}>Sign in</button></>}</div>}";
  const nextSwitchBlock = "{!setup && registrationEnabled && <div className=\"auth-switch\">{mode === 'login' ? <>Have a family invitation code? <button type=\"button\" onClick={()=>setMode('register')}>Create account</button></> : <>Already have an account? <button type=\"button\" onClick={()=>setMode('login')}>Sign in</button></>}</div>}";
  if (!appSource.includes(switchBlock)) throw new Error('Could not locate auth mode switch.');
  appSource = appSource.replace(switchBlock, nextSwitchBlock);

  appSource = appSource.replace("function AuthScreen({ onAuth }) {", "function AuthScreen({ onAuth }) { // JARVIS_MULTI_USER_UI");
  await writeFile(appPath, appSource, 'utf8');
}

// JARVIS_WORKOUT_HISTORY_UI: detailed workout history and navigation entry.
const historyAppPath = 'src/App.jsx';
let historySource = await readFile(historyAppPath, 'utf8');
if (!historySource.includes('JARVIS_WORKOUT_HISTORY_UI')) {
  const oldNavEntry = "  { id: 'progress', label: 'Progress', icon: TrendingUp },\n  { id: 'equipment', label: 'My Gym', icon: PackageCheck },";
  const newNavEntry = "  { id: 'progress', label: 'Progress', icon: TrendingUp },\n  { id: 'history', label: 'Workout History', icon: ClipboardList },\n  { id: 'equipment', label: 'My Gym', icon: PackageCheck },";
  if (!historySource.includes(oldNavEntry)) throw new Error('Main navigation entry not found.');
  historySource = historySource.replace(oldNavEntry, newNavEntry);

  const oldIconMap = "progress: TrendingUp, equipment: PackageCheck";
  if (!historySource.includes(oldIconMap)) throw new Error('Navigation icon map not found.');
  historySource = historySource.replace(oldIconMap, "progress: TrendingUp, history: ClipboardList, equipment: PackageCheck");

  const oldNavigate = "  const navigate = (id) => { setTab(id); setMobileMenu(false); };";
  const newNavigate = [
    "  const [selectedHistoryWorkoutId, setSelectedHistoryWorkoutId] = useState(null);",
    "  const navigate = (id) => { if (id === 'history') setSelectedHistoryWorkoutId(null); setTab(id); setMobileMenu(false); };",
    "  const openWorkoutHistory = (workoutId = null) => { setSelectedHistoryWorkoutId(workoutId || null); setTab('history'); setMobileMenu(false); };"
  ].join("\n");
  if (!historySource.includes(oldNavigate)) throw new Error('Navigation handler not found.');
  historySource = historySource.replace(oldNavigate, newNavigate);

  const oldHomeRoute = '<HomePage user={user} greeting={greeting} hasActiveWorkoutDraft={hasActiveWorkoutDraft} dashboard={dashboard} plan={plan} workouts={workouts} meals={meals} suggestions={suggestions} equipment={equipment} onNavigate={navigate} onRefresh={refresh}/>';
  const newHomeRoute = '<HomePage user={user} greeting={greeting} hasActiveWorkoutDraft={hasActiveWorkoutDraft} dashboard={dashboard} plan={plan} workouts={workouts} meals={meals} suggestions={suggestions} equipment={equipment} onNavigate={navigate} onOpenHistory={openWorkoutHistory} onRefresh={refresh}/>';
  if (!historySource.includes(oldHomeRoute)) throw new Error('Home page route not found.');
  historySource = historySource.replace(oldHomeRoute,newHomeRoute);

  const oldProgressRoute = "{tab==='progress' && <ProgressPage workouts={workouts} metrics={metrics} token={token} user={user} onRefresh={refresh} flash={flash}/>}"; 
  const newProgressRoute = "{tab==='progress' && <ProgressPage workouts={workouts} metrics={metrics} token={token} user={user} onRefresh={refresh} flash={flash} onOpenHistory={openWorkoutHistory}/>} \n        {tab==='history' && <WorkoutHistoryPage workouts={workouts} selectedWorkoutId={selectedHistoryWorkoutId} onSelectWorkout={setSelectedHistoryWorkoutId} onNavigate={navigate}/>}"; 
  if (!historySource.includes(oldProgressRoute)) throw new Error('Progress page route not found.');
  historySource = historySource.replace(oldProgressRoute,newProgressRoute);

  const oldHomeSignature = "function HomePage({ user, greeting, dashboard, plan, workouts, meals, suggestions, equipment, onNavigate, onRefresh, hasActiveWorkoutDraft }) {";
  const newHomeSignature = "function HomePage({ user, greeting, dashboard, plan, workouts, meals, suggestions, equipment, onNavigate, onOpenHistory, onRefresh, hasActiveWorkoutDraft }) {";
  if (!historySource.includes(oldHomeSignature)) throw new Error('HomePage signature not found.');
  historySource = historySource.replace(oldHomeSignature,newHomeSignature);

  const oldVolume = '<MetricCard label="Training volume" value={fmt(dashboard?.volume ?? 0)} unit=" kg" icon={Weight} change="Completed set volume"/>';
  const newVolume = '<button type="button" className="metric-card-action" onClick={() => onOpenHistory()} aria-label="Open detailed workout history"><MetricCard label="Training volume" value={fmt(dashboard?.volume ?? 0)} unit=" kg" icon={Weight} change="Completed set volume"/></button>';
  if (!historySource.includes(oldVolume)) throw new Error('Home training volume metric not found.');
  historySource = historySource.replace(oldVolume,newVolume);

  const oldViewAll = "<button className=\"text-link\" onClick={()=>onNavigate('progress')}>View all <ArrowRight size={14}/></button>";
  const newViewAll = '<button className="text-link" onClick={()=>onOpenHistory()}>View all <ArrowRight size={14}/></button>';
  if (!historySource.includes(oldViewAll)) throw new Error('Recent sessions View all button not found.');
  historySource = historySource.replace(oldViewAll,newViewAll);

  const oldRowOpen = '<div className="recent-row" key={w._id}>';
  const newRowOpen = '<button type="button" className="recent-row recent-row-action" key={w._id} onClick={() => onOpenHistory(w._id)}>';
  if (!historySource.includes(oldRowOpen)) throw new Error('Recent workout row not found.');
  historySource = historySource.replace(oldRowOpen,newRowOpen);
  const oldRowClose = '<div className="recent-volume">{fmt(w.volume)} <small>kg</small></div></div>)}</div>';
  const newRowClose = '<div className="recent-volume">{fmt(w.volume)} <small>kg</small></div></button>)}</div>';
  if (!historySource.includes(oldRowClose)) throw new Error('Recent workout row close not found.');
  historySource = historySource.replace(oldRowClose,newRowClose);

  const oldProgressSignature = "function ProgressPage({ workouts,metrics,token,user,onRefresh,flash }) {";
  const newProgressSignature = "function ProgressPage({ workouts,metrics,token,user,onRefresh,flash,onOpenHistory }) {";
  if (!historySource.includes(oldProgressSignature)) throw new Error('ProgressPage signature not found.');
  historySource = historySource.replace(oldProgressSignature,newProgressSignature);

  const oldLifetime = '<MetricCard label="Lifetime volume" value={`${fmt(volume)}`} unit=" kg" icon={Weight}/>';
  const newLifetime = '<button type="button" className="metric-card-action" onClick={()=>onOpenHistory()} aria-label="Open detailed workout history"><MetricCard label="Lifetime volume" value={`${fmt(volume)}`} unit=" kg" icon={Weight}/></button>';
  if (!historySource.includes(oldLifetime)) throw new Error('Lifetime volume metric not found.');
  historySource = historySource.replace(oldLifetime,newLifetime);

  const progressStart = historySource.indexOf('function EquipmentPage(');
  if (progressStart < 0) throw new Error('EquipmentPage insertion point not found.');
  const historyPage = String.raw`const workoutSessionVolume = (workout) => (workout?.exercises || []).reduce((total, exercise) => total + (exercise.sets || []).reduce((sum, set) => sum + (set.completed !== false ? (Number(set.weight) || 0) * (Number(set.reps) || 0) : 0), 0), 0);
const workoutSetCount = (workout) => (workout?.exercises || []).reduce((total, exercise) => total + (exercise.sets || []).length, 0);
const workoutCompletedSetCount = (workout) => (workout?.exercises || []).reduce((total, exercise) => total + (exercise.sets || []).filter((set) => set.completed !== false).length, 0);
const workoutWeightText = (value) => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

function WorkoutHistoryPage({workouts,selectedWorkoutId,onSelectWorkout,onNavigate}) {
  const orderedWorkouts = useMemo(() => [...(workouts || [])].sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()),[workouts]);
  const selectedWorkout = orderedWorkouts.find(workout=>String(workout._id)===String(selectedWorkoutId)) || orderedWorkouts[0] || null;
  const totalVolume = orderedWorkouts.reduce((total,workout)=>total+workoutSessionVolume(workout),0);
  const totalSets = orderedWorkouts.reduce((total,workout)=>total+workoutSetCount(workout),0);
  const completedSets = orderedWorkouts.reduce((total,workout)=>total+workoutCompletedSetCount(workout),0);
  const exerciseVolume = (exercise) => (exercise.sets || []).reduce((total,set)=>total+(set.completed !== false ? (Number(set.weight)||0)*(Number(set.reps)||0) : 0),0);
  const setCount = workoutSetCount(selectedWorkout);
  const setDone = workoutCompletedSetCount(selectedWorkout);
  return <>
    <SectionHead eyebrow="EVERY SESSION, EVERY SET" title="Workout history" subtitle="Choose any workout to see exactly what you trained, the weight you used and every recorded set." action={<button type="button" className="btn ghost" onClick={()=>onNavigate('progress')}>Progress overview <ArrowRight size={14}/></button>}/>
    <div className="history-stat-grid">
      <div className="history-stat-card"><span>Sessions logged</span><strong>{orderedWorkouts.length}</strong></div>
      <div className="history-stat-card"><span>Sets completed</span><strong>{fmt(completedSets)} <small>/ {fmt(totalSets)}</small></strong></div>
      <div className="history-stat-card"><span>Completed volume</span><strong>{fmt(totalVolume)} <small>kg</small></strong></div>
    </div>
    {orderedWorkouts.length ? <div className="history-workout-layout">
      <div className="panel history-workout-list-panel">
        <div className="panel-head"><div><div className="eyebrow muted">YOUR SESSIONS</div><h3>Select a workout</h3></div><span className="count-badge">{orderedWorkouts.length}</span></div>
        <div className="history-workout-list">{orderedWorkouts.map(workout=><button type="button" key={workout._id} className={selectedWorkout && String(selectedWorkout._id)===String(workout._id) ? 'history-workout-choice selected' : 'history-workout-choice'} onClick={()=>onSelectWorkout(workout._id)}>
          <span className="history-workout-date">{new Date(workout.date).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</span>
          <strong>{workout.title || 'Workout session'}</strong>
          <span className="history-workout-meta">{workout.type || 'Training'} · {workout.exercises?.length || 0} exercises · {workout.durationMinutes || '—'} min</span>
          <span className="history-workout-volume">{fmt(workoutSessionVolume(workout))} kg <ChevronRight size={14}/></span>
        </button>)}</div>
      </div>
      {selectedWorkout ? <section className="history-workout-detail">
        <div className="panel history-detail-heading">
          <div className="history-detail-title-row"><div><div className="eyebrow muted">{new Date(selectedWorkout.date).toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div><h2>{selectedWorkout.title || 'Workout session'}</h2><p>{selectedWorkout.type || 'Training'} · {selectedWorkout.durationMinutes || '—'} minutes{selectedWorkout.intensity ? ' · '+selectedWorkout.intensity+' intensity' : ''}{selectedWorkout.energy ? ' · '+selectedWorkout.energy+' energy' : ''}</p></div><span className="history-detail-icon"><Dumbbell size={22}/></span></div>
          <div className="history-detail-stats"><div><span>Exercises</span><strong>{selectedWorkout.exercises?.length || 0}</strong></div><div><span>Completed sets</span><strong>{setDone} / {setCount}</strong></div><div><span>Session volume</span><strong>{fmt(workoutSessionVolume(selectedWorkout))} kg</strong></div></div>
          {selectedWorkout.notes && <div className="history-session-notes"><strong>Session notes</strong><p>{selectedWorkout.notes}</p></div>}
        </div>
        <div className="history-exercise-list">{(selectedWorkout.exercises || []).map((exercise,exerciseIndex)=><section className="panel history-exercise-card" key={exercise._id || exercise.name || exerciseIndex}>
          <div className="history-exercise-heading"><div><span className="history-exercise-index">{String(exerciseIndex+1).padStart(2,'0')}</span><h3>{exercise.name || 'Exercise'}</h3><p>{exercise.muscleGroup || 'Muscle group not recorded'} · {exercise.equipment || 'Equipment not recorded'}</p></div><div className="history-exercise-volume"><strong>{fmt(exerciseVolume(exercise))} kg</strong><small>completed volume</small></div></div>
          <div className="history-set-table-scroll"><div className="history-set-table">
            <div className="history-set-row history-set-row-heading"><span>Set</span><span>Type</span><span>Weight</span><span>Reps</span><span>RPE</span><span>Status</span><span>Volume</span></div>
            {(exercise.sets || []).map((set,setIndex)=><div className="history-set-row" key={set._id || setIndex}>
              <strong>{String(setIndex+1).padStart(2,'0')}</strong><span>{set.setType || 'Working'}</span><strong>{workoutWeightText(set.weight)} kg</strong><span>{fmt(set.reps)} reps</span><span>{set.rpe == null ? '—' : workoutWeightText(set.rpe)}</span><span className={'history-set-status '+(set.completed === true ? 'complete' : set.completed === false ? 'pending' : 'recorded')}>{set.completed === true ? 'Done' : set.completed === false ? 'Not marked' : 'Recorded'}</span><span>{set.completed !== false ? workoutWeightText((Number(set.weight)||0)*(Number(set.reps)||0))+' kg' : '—'}</span>
            </div>)}
          </div></div>
        </section>)}</div>
        <p className="history-volume-note">Set volume is calculated as weight × reps. Sets marked as not completed remain visible, but are excluded from completed training volume.</p>
      </section> : null}
    </div> : <div className="panel"><Empty message="No workouts have been recorded yet. Your sessions will appear here after you save a workout." action="Log your first workout" onClick={()=>onNavigate('train')}/></div>}
  </>;
}

`;
  historySource = historySource.slice(0, progressStart) + historyPage + '\n' + historySource.slice(progressStart);
  const oldProgressVolumeCalc = "const volume=workouts.reduce((a,w)=>a+(Number(w.volume)||0),0);const max=Math.max(1,...workouts.slice(0,7).map(w=>w.volume||0));";
  const newProgressVolumeCalc = "const volume=workouts.reduce((total,w)=>total+workoutSessionVolume(w),0);const max=Math.max(1,...workouts.slice(0,7).map(workoutSessionVolume));";
  if (!historySource.includes(oldProgressVolumeCalc)) throw new Error('Progress volume calculation not found.');
  historySource = historySource.replace(oldProgressVolumeCalc, newProgressVolumeCalc);

  const oldProgressRowOpen = '<div className="history-row" key={w._id}>';
  const newProgressRowOpen = '<button type="button" className="history-row history-row-action" key={w._id} onClick={()=>onOpenHistory(w._id)}>';
  if (!historySource.includes(oldProgressRowOpen)) throw new Error('Progress session row not found.');
  historySource = historySource.replace(oldProgressRowOpen,newProgressRowOpen);
  const oldProgressRowClose = '<div className="recent-volume">{fmt(w.volume)}<small>kg</small></div></div>)}';
  const newProgressRowClose = '<div className="recent-volume">{fmt(workoutSessionVolume(w))}<small>kg</small></div><ChevronRight size={15}/></button>)}';
  if (!historySource.includes(oldProgressRowClose)) throw new Error('Progress session row close not found.');
  historySource = historySource.replace(oldProgressRowClose,newProgressRowClose);

  // Derive displayed volume from the actual saved sets, not a stale cached field.
  historySource = historySource.replaceAll("fmt(dashboard?.volume ?? 0)", "workoutWeightText(workouts.reduce((total,workout)=>total+workoutSessionVolume(workout),0))");
  historySource = historySource.replaceAll("fmt(w.volume)", "workoutWeightText(workoutSessionVolume(w))");
  historySource = historySource.replaceAll("w.volume||0", "workoutSessionVolume(w)");
  historySource = historySource.replaceAll("fmt(totalVolume)", "workoutWeightText(totalVolume)");
  historySource = historySource.replaceAll("fmt(workoutSessionVolume(workout))", "workoutWeightText(workoutSessionVolume(workout))");
  historySource = historySource.replaceAll("fmt(workoutSessionVolume(selectedWorkout))", "workoutWeightText(workoutSessionVolume(selectedWorkout))");
  historySource = historySource.replaceAll("fmt(exerciseVolume(exercise))", "workoutWeightText(exerciseVolume(exercise))");

  const historyStylePath = 'src/styles.css';
  let historyStyles = await readFile(historyStylePath, 'utf8');
  if (!historyStyles.includes('JARVIS_WORKOUT_HISTORY_STYLES')) {
    historyStyles += '\n/* JARVIS_WORKOUT_HISTORY_STYLES */\n.history-stat-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:18px}.history-stat-card{padding:16px 18px;border:1px solid rgba(255,255,255,.09);border-radius:16px;background:rgba(255,255,255,.025);display:flex;flex-direction:column;gap:8px}.history-stat-card>span,.history-detail-stats span{color:var(--muted,#98a2b3);font-size:12px}.history-stat-card>strong{font-size:clamp(21px,3vw,28px);font-weight:700;font-variant-numeric:tabular-nums}.history-stat-card small{font-size:13px;color:var(--muted,#98a2b3);font-weight:500}.history-workout-layout{display:grid;grid-template-columns:minmax(245px,315px) minmax(0,1fr);gap:16px;align-items:start}.history-workout-list-panel{min-width:0;overflow:hidden}.history-workout-list{display:flex;flex-direction:column;gap:8px}.history-workout-choice{display:flex;flex-direction:column;align-items:flex-start;gap:5px;width:100%;padding:13px 14px;border:1px solid transparent;border-radius:12px;background:rgba(255,255,255,.025);color:inherit;text-align:left;cursor:pointer}.history-workout-choice.selected{border-color:var(--accent,#a3e635);background:rgba(163,230,53,.075)}.history-workout-date,.history-workout-meta{font-size:11px;color:var(--muted,#98a2b3)}.history-workout-choice>strong{font-size:14px}.history-workout-meta{line-height:1.5}.history-workout-volume{display:flex;align-items:center;justify-content:space-between;width:100%;margin-top:3px;font-size:12px;font-weight:650}.history-workout-detail{display:flex;flex-direction:column;gap:14px;min-width:0}.history-detail-title-row{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}.history-detail-title-row h2{margin:5px 0;font-size:clamp(20px,3vw,28px)}.history-detail-title-row p,.history-session-notes p{margin:0;color:var(--muted,#98a2b3);font-size:12px;line-height:1.6}.history-detail-icon{width:42px;height:42px;flex:0 0 42px;display:grid;place-items:center;border-radius:13px;background:rgba(163,230,53,.09);color:var(--accent,#a3e635)}.history-detail-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:18px}.history-detail-stats>div{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:12px;background:rgba(255,255,255,.035)}.history-detail-stats strong{font-size:16px;font-variant-numeric:tabular-nums}.history-session-notes{margin-top:14px;padding-top:13px;border-top:1px solid rgba(255,255,255,.08)}.history-session-notes strong{display:block;margin-bottom:5px;font-size:12px}.history-exercise-list{display:flex;flex-direction:column;gap:12px;min-width:0}.history-exercise-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px}.history-exercise-heading>div:first-child{min-width:0;position:relative;padding-left:36px}.history-exercise-heading h3{margin:0 0 4px;font-size:15px}.history-exercise-heading p{margin:0;color:var(--muted,#98a2b3);font-size:11px}.history-exercise-index{position:absolute;left:0;top:0;color:var(--accent,#a3e635);font-size:12px;font-weight:700}.history-exercise-volume{display:flex;flex-direction:column;align-items:flex-end;gap:4px;white-space:nowrap}.history-exercise-volume strong{font-size:14px}.history-exercise-volume small{font-size:10px;color:var(--muted,#98a2b3)}.history-set-table-scroll{width:100%;overflow-x:auto}.history-set-table{min-width:620px}.history-set-row{display:grid;grid-template-columns:42px 1.05fr 1fr .8fr .55fr .95fr 1fr;gap:8px;align-items:center;min-height:42px;padding:8px 10px;border-top:1px solid rgba(255,255,255,.055);font-size:11px;font-variant-numeric:tabular-nums}.history-set-row-heading{min-height:32px;border-top:0;color:var(--muted,#98a2b3);font-size:10px;font-weight:650;text-transform:uppercase}.history-set-status{display:inline-flex;align-items:center;width:max-content;max-width:100%;padding:4px 7px;border-radius:99px;font-size:10px;font-weight:650}.history-set-status.complete{background:rgba(163,230,53,.1);color:var(--accent,#a3e635)}.history-set-status.pending{background:rgba(255,255,255,.06);color:var(--muted,#98a2b3)}.history-set-status.recorded{background:rgba(96,165,250,.1);color:#93c5fd}.history-volume-note{color:var(--muted,#98a2b3);font-size:11px;line-height:1.6}.metric-card-action{display:block;width:100%;min-width:0;padding:0;border:0;background:transparent;color:inherit;text-align:left;cursor:pointer;border-radius:16px}.recent-row-action,.history-row-action{width:100%;border:0;background:transparent;color:inherit;text-align:left;font:inherit;cursor:pointer}.recent-row-action:focus-visible,.history-row-action:focus-visible,.metric-card-action:focus-visible,.history-workout-choice:focus-visible{outline:2px solid var(--accent,#a3e635);outline-offset:3px}.history-progress-actions{display:flex;gap:10px;flex-wrap:wrap}@media(max-width:980px){.history-workout-layout{grid-template-columns:1fr}.history-workout-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:620px){.history-stat-grid{grid-template-columns:1fr 1fr}.history-detail-stats{grid-template-columns:1fr 1fr}.history-workout-list{grid-template-columns:1fr}.history-progress-actions{width:100%}.history-exercise-volume strong{font-size:12px}}';
    await writeFile(historyStylePath, historyStyles, 'utf8');
  }
  const oldMobileNav = `<nav className="mobile-nav">{['home','train','nutrition','jarvis'].map(id=>{const Icon=iconFor(id);return <button key={id} onClick={()=>navigate(id)} className={tab===id?'selected':''}><Icon size={19}/><span>{id==='home'?'Home':id==='train'?'Train':id==='nutrition'?'Fuel':'JARVIS'}</span></button>})}<button onClick={()=>setMobileMenu(true)}><Menu size={19}/><span>More</span></button></nav>`;
  const newMobileNav = `<nav className="mobile-nav">{['home','train','history','nutrition','jarvis'].map(id=>{const Icon=iconFor(id);return <button key={id} onClick={()=>navigate(id)} className={tab===id?'selected':''}><Icon size={19}/><span>{id==='home'?'Home':id==='train'?'Train':id==='history'?'History':id==='nutrition'?'Fuel':'JARVIS'}</span></button>})}<button onClick={()=>setMobileMenu(true)}><Menu size={19}/><span>More</span></button></nav>`;
  if (!historySource.includes(oldMobileNav)) throw new Error('Could not find the mobile bottom navigation to add Workout History.');
  historySource = historySource.replace(oldMobileNav, newMobileNav);
  await writeFile(historyAppPath, historySource, 'utf8');
}

// JARVIS_WORKOUT_HISTORY_MOBILE_NAV_STYLES: fit the History shortcut into the mobile bottom bar.
const mobileNavStylePath = 'src/styles.css';
let mobileNavStyles = await readFile(mobileNavStylePath, 'utf8');
if (!mobileNavStyles.includes('JARVIS_WORKOUT_HISTORY_MOBILE_NAV_STYLES')) {
  mobileNavStyles += `
/* JARVIS_WORKOUT_HISTORY_MOBILE_NAV_STYLES */
@media (max-width: 720px) {
  .mobile-nav { display: grid !important; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 2px !important; }
  .mobile-nav > button { min-width: 0; padding-left: 2px; padding-right: 2px; gap: 4px; }
  .mobile-nav > button span { font-size: 9px; white-space: nowrap; letter-spacing: -.15px; }
  .mobile-nav > button svg { flex: 0 0 auto; }
}`;
  await writeFile(mobileNavStylePath, mobileNavStyles, 'utf8');
}


// JARVIS_CARDIO_RECOVERY_PROGRESS: cardio-aware logging, recovery state, rest timer and progression.
{
  const appPath = 'src/App.jsx';
  let appSource = await readFile(appPath, 'utf8');

  if (!appSource.includes('JARVIS_CARDIO_RECOVERY_PROGRESS')) {
    const helpers = [
      "const isSameLocalDate = (value, reference = new Date()) => { const date = new Date(value); return Number.isFinite(date.getTime()) && date.getFullYear() === reference.getFullYear() && date.getMonth() === reference.getMonth() && date.getDate() === reference.getDate(); };",
      "const isCardioExercise = (exercise = {}) => exercise.trackingMode === 'cardio' || exercise.muscleGroup === 'Cardio' || /treadmill|elliptical|cross trainer/i.test(String(exercise.name || '') + ' ' + String(exercise.equipment || ''));",
      "function RecoveryGuidance() { return <div className=\"recovery-guidance-grid\"><div className=\"recovery-guidance-item\"><strong>REST & SLEEP</strong><span>Keep the rest of today easy and aim for a full night of sleep to support recovery.</span></div><div className=\"recovery-guidance-item\"><strong>FOOD & PROTEIN</strong><span>Have a balanced meal with a protein source and carbohydrates. Stay close to your usual nutrition targets.</span></div><div className=\"recovery-guidance-item\"><strong>HYDRATION</strong><span>Drink water steadily through the day. Replace extra fluid after a sweaty session without forcing large amounts at once.</span></div><div className=\"recovery-guidance-item\"><strong>ACTIVE RECOVERY</strong><span>Gentle walking and light mobility are fine. Skip another hard session today.</span></div></div>; }",
      "function RestTimer() {",
      "  const [preset, setPreset] = useState(90); const [remaining, setRemaining] = useState(90); const [running, setRunning] = useState(false);",
      "  useEffect(() => { if (!running) return undefined; const interval = window.setInterval(() => setRemaining((value) => { if (value <= 1) { window.clearInterval(interval); setRunning(false); return 0; } return value - 1; }), 1000); return () => window.clearInterval(interval); }, [running]);",
      "  const clock = String(Math.floor(remaining / 60)).padStart(2, '0') + ':' + String(remaining % 60).padStart(2, '0');",
      "  return <section className=\"rest-timer-panel\"><div className=\"rest-timer-copy\"><div className=\"eyebrow muted\">BETWEEN SETS</div><h3>Rest timer</h3><p>Keep your rest periods consistent between working sets.</p></div><div className=\"rest-timer-clock\" aria-live=\"polite\">{clock}</div><div className=\"rest-timer-controls\"><select aria-label=\"Rest interval\" value={preset} onChange={(event) => { const next = Number(event.target.value); setPreset(next); setRemaining(next); setRunning(false); }}><option value={60}>60 sec</option><option value={90}>90 sec</option><option value={120}>2 min</option><option value={180}>3 min</option></select><button type=\"button\" className=\"btn primary small\" onClick={() => { if (remaining === 0) setRemaining(preset); setRunning((value) => !value); }}>{running ? 'Pause' : remaining === 0 ? 'Start again' : 'Start'}</button><button type=\"button\" className=\"btn ghost small\" onClick={() => { setRunning(false); setRemaining(preset); }}>Reset</button></div>{remaining === 0 && <span className=\"rest-timer-finished\">Rest complete — ready for your next set.</span>}</section>;",
      "}",
      "function WorkoutProgression({ workouts }) {",
      "  const names = useMemo(() => [...new Set((workouts || []).flatMap((workout) => (workout.exercises || []).filter((exercise) => exercise.trackingMode !== 'cardio').map((exercise) => exercise.name).filter(Boolean)))].sort(), [workouts]);",
      "  const [selected, setSelected] = useState(''); const name = selected && names.includes(selected) ? selected : names[0] || '';",
      "  const records = useMemo(() => { if (!name) return []; return [...(workouts || [])].sort((a, b) => new Date(a.date) - new Date(b.date)).map((workout) => { const exercise = (workout.exercises || []).find((item) => item.trackingMode !== 'cardio' && String(item.name).toLowerCase() === name.toLowerCase()); if (!exercise) return null; const sets = (exercise.sets || []).filter((set) => set.completed === true && Number(set.weight) > 0 && Number(set.reps) > 0); if (!sets.length) return null; const best = sets.reduce((a, b) => Number(b.weight) * (1 + Number(b.reps) / 30) > Number(a.weight) * (1 + Number(a.reps) / 30) ? b : a); return { date: workout.date, weight: Number(best.weight), reps: Number(best.reps), estimated: Number(best.weight) * (1 + Number(best.reps) / 30) }; }).filter(Boolean).slice(-6); }, [workouts, name]);",
      "  const latest = records[records.length - 1] || null; const previous = records[records.length - 2] || null; const change = latest && previous ? latest.estimated - previous.estimated : null; const max = Math.max(1, ...records.map((record) => record.estimated));",
      "  return <section className=\"panel progression-panel\"><div className=\"panel-head\"><div><div className=\"eyebrow muted\">PROGRESSIVE OVERLOAD</div><h3>Workout progression</h3></div><span className=\"status-pill\">{records.length ? 'TRACKING' : 'NEEDS DATA'}</span></div>{names.length ? <><div className=\"progression-controls\"><Field label=\"Exercise\"><select value={name} onChange={(event) => setSelected(event.target.value)}>{names.map((item) => <option key={item}>{item}</option>)}</select></Field></div>{latest ? <><div className=\"progression-metrics\"><div><span>Latest best set</span><strong>{latest.weight} kg × {latest.reps}</strong></div><div><span>Estimated 1RM</span><strong>{latest.estimated.toFixed(1)} kg</strong></div><div><span>Change vs last session</span><strong className={change === null ? '' : change >= 0 ? 'positive' : 'negative'}>{change === null ? 'First entry' : (change > 0 ? '+' : '') + change.toFixed(1) + ' kg'}</strong></div></div><div className=\"progression-chart\" role=\"img\" aria-label=\"Estimated one-rep-max trend for the last six logged sessions\">{records.map((record, index) => <div className=\"progression-bar-column\" key={String(record.date) + index}><strong>{record.estimated.toFixed(1)}</strong><div className=\"progression-bar-track\"><div className=\"progression-bar-fill\" style={{ height: Math.max(8, record.estimated / max * 100) + '%' }}/></div><small>{new Date(record.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small></div>)}</div><p className=\"progression-note\">Estimated 1RM uses the Epley formula from your best completed set. It is a trend estimate, not a tested max.</p></> : <p className=\"muted-copy\">Mark a strength set as Done and add weight and reps. Your first progression point will appear here.</p>}</> : <p className=\"muted-copy\">Your strength exercise history will appear here. Cardio is tracked separately by time and calories.</p>}</section>;",
      "}"
    ].join('\n');
    const homeAnchor = 'function HomePage(';
    if (!appSource.includes(homeAnchor)) throw new Error('HomePage insertion point not found.');
    appSource = appSource.replace(homeAnchor, helpers + '\n' + homeAnchor);

    const oldLatest = '  const latest = dashboard?.latestWorkout;';
    if (!appSource.includes(oldLatest)) throw new Error('Dashboard latest workout marker not found.');
    appSource = appSource.replace(oldLatest, oldLatest + "\n  const todayWorkout = (workouts || []).find((workout) => isSameLocalDate(workout.date)) || null;");
    appSource = appSource.replace("  const nextAction = !latest ? 'Start your first session' : 'Keep your rhythm going';", "  const nextAction = todayWorkout ? 'Today’s session is logged — recovery comes next' : !latest ? 'Start your first session' : 'Keep your rhythm going';");
    const homeStart = appSource.indexOf('function HomePage(');
    const heroStart = appSource.indexOf('    <div className=\"hero-card\">', homeStart);
    const heroEnd = appSource.indexOf('    <div className=\"metric-grid\">', heroStart);
    if (heroStart < 0 || heroEnd < 0) throw new Error('Dashboard hero boundaries not found.');
    const oldHero = appSource.slice(heroStart, heroEnd).trim();
    const recoveryHero = '<div className=\"hero-card recovery-hero\"><div className=\"hero-copy\"><div className=\"eyebrow\"><span className=\"pulse-dot\"/> SESSION COMPLETE · RECOVERY MODE</div><h2>Today’s workout is done. Recover well.</h2><p>You have already logged today’s session. Let your body recover instead of repeating today’s plan.</p><RecoveryGuidance/><button className=\"btn primary\" onClick={() => onNavigate(\'nutrition\')}>Review today’s nutrition <ArrowRight size={16}/></button></div><div className=\"hero-art\"><div className=\"ring ring-one\"/><div className=\"ring ring-two\"/><div className=\"hero-figure\"><Activity size={70} strokeWidth={1.2}/></div><div className=\"hero-orbit orbit-a\"><Check size={16}/></div><div className=\"hero-orbit orbit-b\"><Target size={17}/></div><div className=\"hero-art-label\">TRAIN<br/><b>RECOVER · REPEAT</b></div></div></div>';
    appSource = appSource.slice(0, heroStart) + '{todayWorkout ? ' + recoveryHero + ' : ' + oldHero + '}\n    ' + appSource.slice(heroEnd);

    const trainStart = appSource.indexOf('function TrainPage(');
    const nutritionStart = appSource.indexOf('function NutritionPage(', trainStart);
    if (trainStart < 0 || nutritionStart < 0) throw new Error('TrainPage boundaries not found.');
    let trainSource = appSource.slice(trainStart, nutritionStart);
    trainSource = trainSource.replace('function TrainPage({ token, plan, workouts, equipment, onRefresh, flash }) {', "function TrainPage({ token, plan, workouts, equipment, onRefresh, flash }) { // JARVIS_CARDIO_RECOVERY_PROGRESS\n  const todayWorkout = (workouts || []).find((workout) => isSameLocalDate(workout.date)) || null;");
    trainSource = trainSource.replace(
      "const [exercise, setExercise] = useState(() => restoredDraft?.exercise || { name: '', muscleGroup: 'Chest', equipment: 'Machine', sets: 3, weight: '', reps: 10 });",
      "const [exercise, setExercise] = useState(() => restoredDraft?.exercise || { name: '', muscleGroup: 'Chest', equipment: 'Machine', sets: 3, weight: '', reps: 10, durationMinutes: 20, caloriesBurned: 100 });"
    );

    const oldAppend = [
      '  const append = (event) => {',
      '    event.preventDefault();',
      '    if (!exercise.name.trim()) return;',
      '    const count = Math.max(1, Math.min(12, Number(exercise.sets) || 1));',
      '    setExercises((prev) => [...prev, { name: exercise.name.trim(), muscleGroup: exercise.muscleGroup, equipment: exercise.equipment, sets: Array.from({ length: count }, () => makeSet(exercise.weight, exercise.reps)) }]);',
      "    setExercise((current) => ({ ...current, name: '', weight: '' }));",
      '  };'
    ].join('\n');
    const newAppend = [
      '  const append = (event) => {',
      '    event.preventDefault(); if (!exercise.name.trim()) return;',
      '    if (isCardioExercise(exercise)) {',
      "      if (Number(exercise.durationMinutes) <= 0 || Number(exercise.caloriesBurned) <= 0) { flash('Enter cardio duration and calories burned.'); return; }",
      "      setExercises((prev) => [...prev, { name: exercise.name.trim(), muscleGroup: 'Cardio', equipment: exercise.equipment, trackingMode: 'cardio', durationMinutes: Number(exercise.durationMinutes), caloriesBurned: Number(exercise.caloriesBurned), sets: [] }]);",
      '    } else {',
      '      const count = Math.max(1, Math.min(12, Number(exercise.sets) || 1));',
      "      setExercises((prev) => [...prev, { name: exercise.name.trim(), muscleGroup: exercise.muscleGroup, equipment: exercise.equipment, trackingMode: 'strength', sets: Array.from({ length: count }, () => makeSet(exercise.weight, exercise.reps)) }]);",
      '    }',
      "    setExercise((current) => ({ ...current, name: '', weight: '' }));",
      '  };'
    ].join('\n');
    if (!trainSource.includes(oldAppend)) throw new Error('Exercise append handler not found.');
    trainSource = trainSource.replace(oldAppend, newAppend);

    const oldSuggested = [
      '  const addSuggested = (suggested) => {',
      '    if (exercises.some((item) => item.name === suggested.name)) return;',
      '    const count = Math.max(1, Math.min(12, Number(suggested.sets) || 3));',
      '    setExercises((prev) => [...prev, { name: suggested.name, muscleGroup: suggested.muscleGroup, equipment: suggested.equipment, sets: Array.from({ length: count }, () => makeSet(0, repsFromPlan(suggested.reps))) }]);',
      '  };'
    ].join('\n');
    const newSuggested = [
      '  const addSuggested = (suggested) => {',
      '    if (exercises.some((item) => item.name === suggested.name)) return;',
      "    if (isCardioExercise(suggested)) { setExercises((prev) => [...prev, { name: suggested.name, muscleGroup: 'Cardio', equipment: suggested.equipment, trackingMode: 'cardio', durationMinutes: Number(suggested.durationMinutes) || 20, caloriesBurned: Number(suggested.caloriesBurned) || 0, sets: [] }]); return; }",
      '    const count = Math.max(1, Math.min(12, Number(suggested.sets) || 3));',
      "    setExercises((prev) => [...prev, { name: suggested.name, muscleGroup: suggested.muscleGroup, equipment: suggested.equipment, trackingMode: 'strength', sets: Array.from({ length: count }, () => makeSet(0, repsFromPlan(suggested.reps))) }]);",
      '  };'
    ].join('\n');
    if (!trainSource.includes(oldSuggested)) throw new Error('Suggested exercise handler not found.');
    trainSource = trainSource.replace(oldSuggested, newSuggested);

    const oldLoadPlan = [
      '  const loadPlan = () => {',
      '    if (!plan?.exercises?.length) return;',
      '    setExercises(plan.exercises.map((item) => ({ name: item.name, muscleGroup: item.muscleGroup, equipment: item.equipment, sets: Array.from({ length: Math.max(1, Math.min(12, Number(item.sets) || 3)) }, () => makeSet(0, repsFromPlan(item.reps))) })));',
      '    setForm(true);',
      '  };'
    ].join('\n');
    const newLoadPlan = [
      '  const loadPlan = () => {',
      '    if (!plan?.exercises?.length) return;',
      "    setExercises(plan.exercises.map((item) => isCardioExercise(item) ? ({ name: item.name, muscleGroup: 'Cardio', equipment: item.equipment, trackingMode: 'cardio', durationMinutes: Number(item.durationMinutes) || 20, caloriesBurned: Number(item.caloriesBurned) || 0, sets: [] }) : ({ name: item.name, muscleGroup: item.muscleGroup, equipment: item.equipment, trackingMode: 'strength', sets: Array.from({ length: Math.max(1, Math.min(12, Number(item.sets) || 3)) }, () => makeSet(0, repsFromPlan(item.reps))) })));",
      '    setForm(true);',
      '  };'
    ].join('\n');
    if (!trainSource.includes(oldLoadPlan)) throw new Error('Plan loader not found.');
    trainSource = trainSource.replace(oldLoadPlan, newLoadPlan);

    const saveStart = trainSource.indexOf('  const save = async () => {');
    const saveEnd = trainSource.indexOf('\n  return <>', saveStart);
    if (saveStart < 0 || saveEnd < 0) throw new Error('Workout save function boundaries not found.');
    const newSave = [
      '  const save = async () => {',
      "    if (!exercises.length) { flash('Add at least one exercise first.'); return; }",
      "    const invalid = exercises.find((item) => !item.name.trim() || (item.trackingMode === 'cardio' ? Number(item.durationMinutes) <= 0 || Number(item.caloriesBurned) <= 0 : !item.sets.length || item.sets.some((set) => Number(set.reps) <= 0)));",
      "    if (invalid) { flash(invalid.trackingMode === 'cardio' ? 'Enter duration and calories burned for ' + invalid.name + '.' : 'Check ' + invalid.name + ': every set needs at least one rep.'); return; }",
      '    setSaving(true);',
      '    try {',
      "      await api('/workouts', token, { method: 'POST', body: JSON.stringify({ title, type, durationMinutes: duration, intensity, energy, notes, exercises: exercises.map((item) => ({ name: item.name, muscleGroup: item.muscleGroup, equipment: item.equipment, trackingMode: item.trackingMode === 'cardio' ? 'cardio' : 'strength', durationMinutes: Number(item.durationMinutes) || 0, caloriesBurned: Number(item.caloriesBurned) || 0, sets: item.trackingMode === 'cardio' ? [] : item.sets.map((set) => ({ setType: set.setType || 'Working', weight: Number(set.weight) || 0, reps: Number(set.reps) || 0, rpe: set.rpe === '' ? null : Number(set.rpe), completed: set.completed === true })) })) }) });",
      "      setForm(false); setExercises([]); setNotes(''); setDraftRestored(false); try { localStorage.removeItem(draftKey); } catch {}",
      "      flash('Workout saved. Strength sets and cardio time/calories have been recorded.'); await onRefresh();",
      "    } catch (error) { flash(error.message); } finally { setSaving(false); }",
      '  };'
    ].join('\n');
    trainSource = trainSource.slice(0, saveStart) + newSave + trainSource.slice(saveEnd);

    // Cardio equipment exposes duration and calories instead of set, weight and rep fields.
    trainSource = trainSource.replace("'Treadmill','Bike'", "'Treadmill','Elliptical cross trainer','Bike'");
    const fieldsStart = trainSource.indexOf('<Field label="Number of sets">');
    const addButton = trainSource.indexOf('<button className="btn primary add-exercise-btn"', fieldsStart);
    if (fieldsStart < 0 || addButton < 0) throw new Error('Strength input fields not found.');
    const strengthFields = trainSource.slice(fieldsStart, addButton);
    const cardioFields = '<>{isCardioExercise(exercise) ? <><Field label="Duration (minutes)"><input type="number" min="1" max="600" value={exercise.durationMinutes ?? 20} onChange={(e) => setExercise({ ...exercise, durationMinutes: e.target.value })}/></Field><Field label="Calories burned (kcal)"><input type="number" min="1" max="3000" value={exercise.caloriesBurned ?? 100} onChange={(e) => setExercise({ ...exercise, caloriesBurned: e.target.value })} placeholder="From machine display"/></Field></> : <>' + strengthFields + '</>}</>';
    trainSource = trainSource.slice(0, fieldsStart) + cardioFields + trainSource.slice(addButton);

    // The "today" recommendation is replaced by recovery guidance once a session has been saved.
    trainSource = trainSource.replace('{plan && <div className="plan-banner">', '{plan && !todayWorkout && <div className="plan-banner">');
    trainSource = trainSource.replace('{plan?.exercises?.length ? plan.exercises.map', '{todayWorkout ? <RecoveryGuidance/> : plan?.exercises?.length ? plan.exercises.map');

    // Cardio items show only their duration and calorie total, not empty set editors.
    const oldCount = '<div className="added-title">SESSION EXERCISES <span>{exercises.length} added · {exercises.reduce((sum, item) => sum + item.sets.length, 0)} sets</span></div>';
    const newCount = '<div className="added-title">SESSION EXERCISES <span>{exercises.length} added · {exercises.reduce((sum, item) => sum + (item.trackingMode === \'cardio\' ? 0 : item.sets.length), 0)} strength sets · {exercises.filter((item) => item.trackingMode === \'cardio\').length} cardio</span></div>';
    if (!trainSource.includes(oldCount)) throw new Error('Workout exercise counter not found.');
    trainSource = trainSource.replace(oldCount, newCount);
    const oldExerciseSub = '<span>{item.muscleGroup} · {item.equipment} · {item.sets.length} sets</span>';
    const newExerciseSub = '<span>{item.muscleGroup} · {item.equipment} · {item.trackingMode === \'cardio\' ? (item.durationMinutes + \' min · \' + item.caloriesBurned + \' kcal\') : (item.sets.length + \' sets\')}</span>';
    if (!trainSource.includes(oldExerciseSub)) throw new Error('Workout exercise summary not found.');
    trainSource = trainSource.replace(oldExerciseSub, newExerciseSub);
    const editorStart = trainSource.indexOf('          <div className="set-editor-list">');
    const editorEnd = trainSource.indexOf('\n        </section>)}', editorStart);
    if (editorStart < 0 || editorEnd < 0) throw new Error('Workout set-editor boundaries not found.');
    const editor = trainSource.slice(editorStart, editorEnd);
    const cardioSummary = '<div className="cardio-log-summary"><div><strong>{item.durationMinutes}</strong><span>minutes</span></div><div><strong>{item.caloriesBurned}</strong><span>kcal burned</span></div></div>';
    trainSource = trainSource.slice(0, editorStart) + "{item.trackingMode === 'cardio' ? " + cardioSummary + ' : <>' + editor + '</>}' + trainSource.slice(editorEnd);

    // Keep recovery visible in the training workspace and add the timer and progression report.
    trainSource = trainSource.replace('    {draftRestored &&', '    <RestTimer/>\n    {todayWorkout && <div className="plan-banner recovery-plan-banner"><div className="plan-banner-icon"><Activity size={21}/></div><div className="plan-banner-body"><div className="eyebrow">SESSION LOGGED · RECOVERY MODE</div><h3>Today’s training is complete</h3><p>You have already logged a session today. Prioritise a balanced meal, hydration, gentle movement and sleep.</p></div></div>}\n    {draftRestored &&');
    const trainClose = trainSource.lastIndexOf('  </>;');
    if (trainClose < 0) throw new Error('Training component closing fragment not found.');
    trainSource = trainSource.slice(0, trainClose) + '    <WorkoutProgression workouts={workouts}/>\n' + trainSource.slice(trainClose);
    appSource = appSource.slice(0, trainStart) + trainSource + appSource.slice(nutritionStart);

    // Workout history uses cardio metrics rather than rendering an empty set table.
    const historyStart = appSource.indexOf('function WorkoutHistoryPage(');
    const equipmentStart = appSource.indexOf('function EquipmentPage(', historyStart);
    if (historyStart >= 0 && equipmentStart > historyStart) {
      let historySource = appSource.slice(historyStart, equipmentStart);
      const oldHistoryVolume = '<div className="history-exercise-volume"><strong>{workoutWeightText(exerciseVolume(exercise))} kg</strong><small>completed volume</small></div>';
      const newHistoryVolume = '<div className="history-exercise-volume"><strong>{exercise.trackingMode === \'cardio\' ? (exercise.durationMinutes + \' min\') : (workoutWeightText(exerciseVolume(exercise)) + \' kg\')}</strong><small>{exercise.trackingMode === \'cardio\' ? (exercise.caloriesBurned + \' kcal burned\') : \'completed volume\'}</small></div>';
      if (!historySource.includes(oldHistoryVolume)) throw new Error('Workout history volume markup not found.');
      historySource = historySource.replace(oldHistoryVolume, newHistoryVolume);
      const tableStart = historySource.indexOf('          <div className="history-set-table-scroll">');
      const tableEnd = historySource.indexOf('\n        </section>)}</div>', tableStart);
      if (tableStart < 0 || tableEnd < 0) throw new Error('Workout history table boundaries not found.');
      const table = historySource.slice(tableStart, tableEnd);
      const summary = '<div className="cardio-history-summary"><div><span>Duration</span><strong>{exercise.durationMinutes} min</strong></div><div><span>Calories burned</span><strong>{exercise.caloriesBurned} kcal</strong></div><p>Cardio is tracked separately from strength-set volume.</p></div>';
      historySource = historySource.slice(0, tableStart) + "{exercise.trackingMode === 'cardio' ? " + summary + ' : (' + table + ')}' + historySource.slice(tableEnd);
      appSource = appSource.slice(0, historyStart) + historySource + appSource.slice(equipmentStart);
    }
    await writeFile(appPath, appSource, 'utf8');

    const stylePath = 'src/styles.css';
    let styles = await readFile(stylePath, 'utf8');
    if (!styles.includes('JARVIS_CARDIO_RECOVERY_PROGRESS_STYLES')) {
      styles += '\n/* JARVIS_CARDIO_RECOVERY_PROGRESS_STYLES */\n.recovery-hero{border-color:rgba(102,194,160,.28)}.recovery-guidance-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:16px 0}.recovery-guidance-item{display:flex;flex-direction:column;gap:6px;padding:12px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(255,255,255,.035)}.recovery-guidance-item strong{font-size:10px;letter-spacing:.08em;color:var(--accent,#a3e635)}.recovery-guidance-item span{font-size:11px;line-height:1.55;color:var(--muted,#98a2b3)}.cardio-log-summary,.cardio-history-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:14px;border:1px solid rgba(255,255,255,.08);border-radius:12px;background:rgba(255,255,255,.025)}.cardio-log-summary>div,.cardio-history-summary>div{display:flex;flex-direction:column;gap:5px}.cardio-log-summary strong,.cardio-history-summary strong{font-size:20px;font-variant-numeric:tabular-nums}.cardio-log-summary span,.cardio-history-summary span{font-size:11px;color:var(--muted,#98a2b3)}.cardio-history-summary p{grid-column:1/-1;margin:0;color:var(--muted,#98a2b3);font-size:10px}.rest-timer-panel{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:16px;margin:0 0 16px;padding:16px 18px;border:1px solid rgba(255,255,255,.09);border-radius:16px;background:rgba(255,255,255,.025)}.rest-timer-copy h3{margin:4px 0;font-size:15px}.rest-timer-copy p{margin:0;color:var(--muted,#98a2b3);font-size:11px}.rest-timer-clock{font-size:34px;font-weight:750;font-variant-numeric:tabular-nums}.rest-timer-controls{display:flex;align-items:center;gap:7px}.rest-timer-controls select{min-height:36px;max-width:100px}.rest-timer-finished{grid-column:1/-1;color:var(--accent,#a3e635);font-size:11px}.progression-panel{margin-top:16px}.progression-controls{max-width:320px;margin-bottom:14px}.progression-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}.progression-metrics>div{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:12px;background:rgba(255,255,255,.035)}.progression-metrics span{font-size:10px;color:var(--muted,#98a2b3)}.progression-metrics strong{font-size:16px;font-variant-numeric:tabular-nums}.progression-metrics .positive{color:var(--accent,#a3e635)}.progression-metrics .negative{color:#f59e9b}.progression-chart{display:flex;align-items:flex-end;gap:12px;min-height:145px;padding:14px 6px 4px;border-bottom:1px solid rgba(255,255,255,.1)}.progression-bar-column{display:flex;flex:1;min-width:0;height:125px;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px}.progression-bar-column>strong{font-size:10px}.progression-bar-track{display:flex;align-items:flex-end;width:min(100%,36px);height:82px;border-radius:7px;background:rgba(255,255,255,.045);overflow:hidden}.progression-bar-fill{width:100%;min-height:4px;border-radius:7px 7px 2px 2px;background:var(--accent,#a3e635)}.progression-bar-column small{font-size:9px;color:var(--muted,#98a2b3);white-space:nowrap}.progression-note{margin:12px 0 0;color:var(--muted,#98a2b3);font-size:10px;line-height:1.5}@media(max-width:900px){.rest-timer-panel{grid-template-columns:1fr auto}.rest-timer-controls{grid-column:1/-1;justify-content:flex-start}}@media(max-width:620px){.recovery-guidance-grid{grid-template-columns:1fr 1fr}.progression-metrics{grid-template-columns:1fr 1fr}.rest-timer-panel{grid-template-columns:1fr auto;gap:10px}.rest-timer-controls{flex-wrap:wrap}}';
      await writeFile(stylePath, styles, 'utf8');
    }
  }

  if (!serverSource.includes('JARVIS_CARDIO_RECOVERY_PROGRESS')) {
    const oldExerciseSchema = 'exercises: [{ name: String, muscleGroup: String, equipment: String, sets: [setSchema] }]';
    const newExerciseSchema = "exercises: [{ name: String, muscleGroup: String, equipment: String, trackingMode: { type: String, enum: ['strength','cardio'], default: 'strength' }, durationMinutes: { type: Number, min: 0, default: 0 }, caloriesBurned: { type: Number, min: 0, default: 0 }, sets: [setSchema] }] // JARVIS_CARDIO_RECOVERY_PROGRESS";
    if (!serverSource.includes(oldExerciseSchema)) throw new Error('Workout exercise schema not found.');
    serverSource = serverSource.replace(oldExerciseSchema, newExerciseSchema);
    const routeStart = serverSource.indexOf('  const exercises = body.exercises.map((exercise) => ({');
    const routeEnd = serverSource.indexOf('  const workout = await Workout.create', routeStart);
    if (routeStart < 0 || routeEnd < 0) throw new Error('Workout API mapping not found.');
    const newMapping = [
      '  const exercises = body.exercises.map((exercise) => {',
      "    const trackingMode = exercise.trackingMode === 'cardio' ? 'cardio' : 'strength';",
      '    return {',
      "      name: String(exercise.name || '').trim(), muscleGroup: String(exercise.muscleGroup || (trackingMode === 'cardio' ? 'Cardio' : 'Full body')),",
      "      equipment: String(exercise.equipment || 'Other'), trackingMode,",
      "      durationMinutes: trackingMode === 'cardio' ? Math.max(0, Number(exercise.durationMinutes) || 0) : 0,",
      "      caloriesBurned: trackingMode === 'cardio' ? Math.max(0, Number(exercise.caloriesBurned) || 0) : 0,",
      "      sets: trackingMode === 'cardio' ? [] : (Array.isArray(exercise.sets) ? exercise.sets.map((set) => ({ setType: allowedSetTypes.has(set.setType) ? set.setType : 'Working', weight: Math.max(0, Number(set.weight) || 0), reps: Math.max(0, Number(set.reps) || 0), rpe: set.rpe === '' || set.rpe === null || set.rpe === undefined ? null : Math.min(10, Math.max(1, Number(set.rpe) || 1)), completed: set.completed === true })) : [])",
      '    };',
      '  });',
      "  if (exercises.some((exercise) => !exercise.name || (exercise.trackingMode === 'cardio' ? exercise.durationMinutes <= 0 || exercise.caloriesBurned <= 0 : !exercise.sets.length))) return res.status(400).json({ message: 'Cardio needs duration and calories burned; strength exercises need at least one set.' });",
      ''
    ].join('\n');
    serverSource = serverSource.slice(0, routeStart) + newMapping + serverSource.slice(routeEnd);
    await writeFile(serverPath, serverSource, 'utf8');
  }
}



// JARVIS_TRAINING_PLANS: saved, user-scoped weekly programmes and day-to-logger loading.
{
  const planAppPath = 'src/App.jsx';
  let planAppSource = await readFile(planAppPath, 'utf8');
  if (!planAppSource.includes('JARVIS_TRAINING_PLANS_UI')) {
    const oldNav = "  { id: 'history', label: 'Workout History', icon: ClipboardList },\n  { id: 'equipment', label: 'My Gym', icon: PackageCheck },";
    const newNav = "  { id: 'history', label: 'Workout History', icon: ClipboardList },\n  { id: 'plans', label: 'Training Plans', icon: CalendarDays },\n  { id: 'equipment', label: 'My Gym', icon: PackageCheck },";
    if (!planAppSource.includes(oldNav)) throw new Error('Training plan navigation insertion point not found.');
    planAppSource = planAppSource.replace(oldNav, newNav);
    const oldIconMap = 'history: ClipboardList, equipment: PackageCheck';
    if (!planAppSource.includes(oldIconMap)) throw new Error('Training plan icon map insertion point not found.');
    planAppSource = planAppSource.replace(oldIconMap, 'history: ClipboardList, plans: CalendarDays, equipment: PackageCheck');
    const iconImport = planAppSource.match(/import\s*\{([^}]+)\}\s*from\s*['"]lucide-react['"]/);
    if (!iconImport) throw new Error('Lucide icon import not found for Training Plans.');
    if (!iconImport[1].includes('CalendarDays')) planAppSource = planAppSource.replace(iconImport[0], iconImport[0].replace('{', '{ CalendarDays,'));

    const historyRoute = "{tab==='history' && <WorkoutHistoryPage workouts={workouts} selectedWorkoutId={selectedHistoryWorkoutId} onSelectWorkout={setSelectedHistoryWorkoutId} onNavigate={navigate}/>}"; 
    if (!planAppSource.includes(historyRoute)) throw new Error('Workout history route not found.');
    planAppSource = planAppSource.replace(historyRoute, historyRoute + "\n        {tab==='plans' && <TrainingPlansPage token={token} onNavigate={navigate}/>}");

    const planComponent = [
      'const TRAINING_PLAN_TEMPLATES = [',
      '  { name: "5-Day Hybrid", description: "Three strength sessions and two conditioning or mobility days.", schedule: [',
      '    { day: "Monday", focus: "Upper body strength", exercises: [{ name: "Dumbbell bench press", muscleGroup: "Chest", equipment: "Dumbbell", sets: 3, reps: "8–10" }, { name: "Lat pulldown", muscleGroup: "Back", equipment: "Machine", sets: 3, reps: "8–12" }, { name: "Shoulder press", muscleGroup: "Shoulders", equipment: "Machine", sets: 3, reps: "8–10" }, { name: "Triceps rope pushdown", muscleGroup: "Triceps", equipment: "Cable", sets: 2, reps: "10–12" }] },',
      '    { day: "Tuesday", focus: "Conditioning", exercises: [{ name: "Incline treadmill walk", muscleGroup: "Cardio", equipment: "Treadmill", trackingMode: "cardio", durationMinutes: 20, caloriesBurned: 0 }, { name: "Elliptical cross trainer", muscleGroup: "Cardio", equipment: "Elliptical cross trainer", trackingMode: "cardio", durationMinutes: 10, caloriesBurned: 0 }] },',
      '    { day: "Wednesday", focus: "Lower body strength", exercises: [{ name: "Leg press", muscleGroup: "Quadriceps", equipment: "Machine", sets: 3, reps: "8–12" }, { name: "Romanian deadlift", muscleGroup: "Hamstrings", equipment: "Dumbbell", sets: 3, reps: "8–10" }, { name: "Leg curl", muscleGroup: "Hamstrings", equipment: "Machine", sets: 3, reps: "10–12" }, { name: "Calf raise", muscleGroup: "Calves", equipment: "Machine", sets: 3, reps: "12–15" }] },',
      '    { day: "Thursday", focus: "Mobility and easy cardio", exercises: [{ name: "Easy elliptical session", muscleGroup: "Cardio", equipment: "Elliptical cross trainer", trackingMode: "cardio", durationMinutes: 15, caloriesBurned: 0 }, { name: "Hip mobility flow", muscleGroup: "Mobility", equipment: "Bodyweight", sets: 2, reps: "8–10" }, { name: "Dead bug", muscleGroup: "Core", equipment: "Bodyweight", sets: 3, reps: "10–12" }] },',
      '    { day: "Friday", focus: "Full body strength", exercises: [{ name: "Goblet squat", muscleGroup: "Quadriceps", equipment: "Dumbbell", sets: 3, reps: "8–12" }, { name: "Dumbbell bench press", muscleGroup: "Chest", equipment: "Dumbbell", sets: 3, reps: "8–10" }, { name: "Seated cable row", muscleGroup: "Back", equipment: "Cable", sets: 3, reps: "8–12" }, { name: "Pallof press", muscleGroup: "Core", equipment: "Cable", sets: 2, reps: "10–12" }] }',
      '  ] },',
      '  { name: "4-Day Upper / Lower", description: "A balanced four-day strength split with recovery between sessions.", schedule: [',
      '    { day: "Monday", focus: "Upper A", exercises: [{ name: "Dumbbell bench press", muscleGroup: "Chest", equipment: "Dumbbell", sets: 3, reps: "8–10" }, { name: "Lat pulldown", muscleGroup: "Back", equipment: "Machine", sets: 3, reps: "8–12" }, { name: "Lateral raise", muscleGroup: "Shoulders", equipment: "Dumbbell", sets: 3, reps: "12–15" }] },',
      '    { day: "Tuesday", focus: "Lower A", exercises: [{ name: "Leg press", muscleGroup: "Quadriceps", equipment: "Machine", sets: 3, reps: "8–12" }, { name: "Romanian deadlift", muscleGroup: "Hamstrings", equipment: "Barbell", sets: 3, reps: "8–10" }, { name: "Calf raise", muscleGroup: "Calves", equipment: "Machine", sets: 3, reps: "12–15" }] },',
      '    { day: "Thursday", focus: "Upper B", exercises: [{ name: "Incline dumbbell press", muscleGroup: "Chest", equipment: "Dumbbell", sets: 3, reps: "8–12" }, { name: "Seated cable row", muscleGroup: "Back", equipment: "Cable", sets: 3, reps: "8–12" }, { name: "Dumbbell curl", muscleGroup: "Biceps", equipment: "Dumbbell", sets: 3, reps: "10–12" }] },',
      '    { day: "Friday", focus: "Lower B", exercises: [{ name: "Goblet squat", muscleGroup: "Quadriceps", equipment: "Dumbbell", sets: 3, reps: "8–12" }, { name: "Leg curl", muscleGroup: "Hamstrings", equipment: "Machine", sets: 3, reps: "10–12" }, { name: "Hip mobility flow", muscleGroup: "Mobility", equipment: "Bodyweight", sets: 2, reps: "8–10" }] }',
      '  ] },',
      '  { name: "3-Day Full Body", description: "Three full-body workouts for a flexible weekly schedule.", schedule: [',
      '    { day: "Monday", focus: "Full body A", exercises: [{ name: "Goblet squat", muscleGroup: "Quadriceps", equipment: "Dumbbell", sets: 3, reps: "8–12" }, { name: "Dumbbell bench press", muscleGroup: "Chest", equipment: "Dumbbell", sets: 3, reps: "8–10" }, { name: "Lat pulldown", muscleGroup: "Back", equipment: "Machine", sets: 3, reps: "8–12" }] },',
      '    { day: "Wednesday", focus: "Full body B", exercises: [{ name: "Leg press", muscleGroup: "Quadriceps", equipment: "Machine", sets: 3, reps: "8–12" }, { name: "Shoulder press", muscleGroup: "Shoulders", equipment: "Machine", sets: 3, reps: "8–10" }, { name: "Seated cable row", muscleGroup: "Back", equipment: "Cable", sets: 3, reps: "8–12" }] },',
      '    { day: "Friday", focus: "Full body C", exercises: [{ name: "Romanian deadlift", muscleGroup: "Hamstrings", equipment: "Dumbbell", sets: 3, reps: "8–10" }, { name: "Incline dumbbell press", muscleGroup: "Chest", equipment: "Dumbbell", sets: 3, reps: "8–12" }, { name: "Pallof press", muscleGroup: "Core", equipment: "Cable", sets: 3, reps: "10–12" }] }',
      '  ] }',
      '];',
      '',
      'function TrainingPlansPage({ token, onNavigate }) {',
      '  const [plans, setPlans] = useState([]); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");',
      '  const loadPlans = async () => { setLoading(true); try { const result = await api("/training-plans", token); setPlans(result.plans || []); } catch (error) { setMessage(error.message || "Could not load your plans."); } finally { setLoading(false); } };',
      '  useEffect(() => { loadPlans(); }, [token]);',
      '  const saveTemplate = async (template) => { setBusy(true); try { await api("/training-plans", token, { method: "POST", body: JSON.stringify(template) }); await loadPlans(); setMessage(template.name + " saved to your plans."); } catch (error) { setMessage(error.message || "Could not save this plan."); } finally { setBusy(false); } };',
      '  const activatePlan = async (plan) => { setBusy(true); try { await api("/training-plans/" + plan._id + "/activate", token, { method: "PATCH" }); await loadPlans(); } catch (error) { setMessage(error.message || "Could not activate this plan."); } finally { setBusy(false); } };',
      '  const deletePlan = async (plan) => { if (!window.confirm("Delete " + plan.name + "? Workout history will remain unchanged.")) return; setBusy(true); try { await api("/training-plans/" + plan._id, token, { method: "DELETE" }); await loadPlans(); } catch (error) { setMessage(error.message || "Could not delete this plan."); } finally { setBusy(false); } };',
      '  const startDay = (plan, day) => { const key = "jf_plan_to_load_" + String(token || "").slice(-16); localStorage.setItem(key, JSON.stringify({ title: plan.name + " · " + day.day + " · " + day.focus, type: day.focus, exercises: day.exercises || [] })); onNavigate("train"); };',
      '  return <><SectionHead eyebrow="PLAN YOUR TRAINING" title="Training plans" subtitle="Save a weekly structure, activate the programme you are following and load any day straight into the workout logger."/>',
      '    {message && <div className="plan-message" role="status">{message}</div>}',
      '    <section className="panel training-template-panel"><div className="panel-head"><div><div className="eyebrow muted">START WITH A STRUCTURE</div><h3>Plan templates</h3></div><span className="count-badge">{TRAINING_PLAN_TEMPLATES.length} templates</span></div><div className="training-template-grid">{TRAINING_PLAN_TEMPLATES.map((template) => <article className="training-template-card" key={template.name}><div className="eyebrow muted">{template.schedule.length} TRAINING DAYS</div><h4>{template.name}</h4><p>{template.description}</p><div className="training-plan-focuses">{template.schedule.map((day) => <span key={day.day}>{day.day.slice(0, 3)} · {day.focus}</span>)}</div><button type="button" className="btn primary small" disabled={busy} onClick={() => saveTemplate(template)}>Save this plan</button></article>)}</div></section>',
      '    <section className="training-saved-plans"><div className="panel-head"><div><div className="eyebrow muted">YOUR PROGRAMMES</div><h3>Saved training plans</h3></div><span className="count-badge">{plans.length}</span></div>',
      '      {loading ? <div className="panel"><p className="muted-copy">Loading your plans…</p></div> : !plans.length ? <div className="panel"><p className="muted-copy">No saved plans yet. Choose a template above to create your first weekly programme.</p></div> : plans.map((plan) => <article className="panel saved-training-plan" key={plan._id}><div className="saved-plan-heading"><div><div className="eyebrow muted">{plan.schedule?.length || 0} TRAINING DAYS</div><h3>{plan.name}</h3><p>{plan.description}</p></div><div className="saved-plan-actions">{plan.active && <span className="status-pill">ACTIVE</span>}<button type="button" className="btn ghost small" disabled={busy || plan.active} onClick={() => activatePlan(plan)}>{plan.active ? "Active plan" : "Activate"}</button><button type="button" className="icon-btn danger" aria-label={"Delete " + plan.name} disabled={busy} onClick={() => deletePlan(plan)}>×</button></div></div>',
      '        <div className="training-plan-day-grid">{(plan.schedule || []).map((day, index) => <div className="training-plan-day" key={day.day + index}><div><span>{day.day}</span><strong>{day.focus}</strong><small>{day.exercises?.length || 0} exercises</small></div><div className="training-plan-exercises">{(day.exercises || []).map((exercise, i) => <span key={exercise.name + i}>{exercise.name}{exercise.trackingMode === "cardio" ? " · " + exercise.durationMinutes + " min" : " · " + exercise.sets + " × " + exercise.reps}</span>)}</div><button type="button" className="btn primary small" onClick={() => startDay(plan, day)}>Start this day <ArrowRight size={14}/></button></div>)}</div></article>)}',
      '    </section></>;',
      '}'
    ].join('\n');
    const equipmentAnchor = 'function EquipmentPage(';
    if (!planAppSource.includes(equipmentAnchor)) throw new Error('Training plans component insertion point not found.');
    planAppSource = planAppSource.replace(equipmentAnchor, planComponent + '\n\n' + equipmentAnchor);

    // Add an effect that receives the selected plan day after navigating into the logger.
    const trainStart = planAppSource.indexOf('function TrainPage(');
    const nutritionStart = planAppSource.indexOf('function NutritionPage(', trainStart);
    if (trainStart < 0 || nutritionStart < 0) throw new Error('TrainPage boundaries not found for selected plan loading.');
    let trainSource = planAppSource.slice(trainStart, nutritionStart);
    const repsLine = "  const repsFromPlan = (value) => { const match = String(value ?? '').match(/\\d+/); return match ? Number(match[0]) : 10; };";
    if (!trainSource.includes(repsLine)) throw new Error('Plan rep conversion helper not found.');
    const planLoadEffect = [
      repsLine,
      '  const pendingPlanKey = "jf_plan_to_load_" + String(token || "").slice(-16);',
      '  useEffect(() => {',
      '    try {',
      '      const pending = JSON.parse(localStorage.getItem(pendingPlanKey) || "null");',
      '      if (!pending || !Array.isArray(pending.exercises)) return;',
      '      setTitle(pending.title || "Training plan session"); setType(pending.type || "Strength");',
      '      setExercises(pending.exercises.map((item) => isCardioExercise(item) ? ({ name: item.name, muscleGroup: "Cardio", equipment: item.equipment, trackingMode: "cardio", durationMinutes: Number(item.durationMinutes) || 20, caloriesBurned: Number(item.caloriesBurned) || 0, sets: [] }) : ({ name: item.name, muscleGroup: item.muscleGroup || "Full body", equipment: item.equipment || "Other", trackingMode: "strength", sets: Array.from({ length: Math.max(1, Math.min(12, Number(item.sets) || 3)) }, () => makeSet(0, repsFromPlan(item.reps))) })));',
      '      setForm(true); setDraftRestored(false); localStorage.removeItem(pendingPlanKey);',
      '    } catch (error) { console.warn("Could not load the selected training plan day:", error); }',
      '  }, [pendingPlanKey]);'
    ].join('\n');
    trainSource = trainSource.replace(repsLine, planLoadEffect);

    // Let the user enter actual machine readings for cardio exercises loaded from a plan.
    const oldCardioSummary = '<div className="cardio-log-summary"><div><strong>{item.durationMinutes}</strong><span>minutes</span></div><div><strong>{item.caloriesBurned}</strong><span>kcal burned</span></div></div>';
    const newCardioSummary = '<div className="cardio-log-summary"><Field label="Duration (minutes)"><input type="number" min="1" max="600" value={item.durationMinutes} onChange={(event) => setExercises((previous) => previous.map((entry, index) => index === exerciseIndex ? { ...entry, durationMinutes: event.target.value } : entry))}/></Field><Field label="Calories burned (kcal)"><input type="number" min="1" max="3000" value={item.caloriesBurned} onChange={(event) => setExercises((previous) => previous.map((entry, index) => index === exerciseIndex ? { ...entry, caloriesBurned: event.target.value } : entry))} placeholder="Enter machine reading"/></Field></div>';
    if (!trainSource.includes(oldCardioSummary)) throw new Error('Cardio summary edit fields not found for plan import.');
    trainSource = trainSource.replace(oldCardioSummary, newCardioSummary);
    planAppSource = planAppSource.slice(0, trainStart) + trainSource + planAppSource.slice(nutritionStart);
    planAppSource = planAppSource.replace('function TrainingPlansPage({ token, onNavigate }) {', 'function TrainingPlansPage({ token, onNavigate }) { // JARVIS_TRAINING_PLANS_UI');
    await writeFile(planAppPath, planAppSource, 'utf8');
  }

  const planStylePath = 'src/styles.css';
  let planStyles = await readFile(planStylePath, 'utf8');
  if (!planStyles.includes('JARVIS_TRAINING_PLANS_STYLES')) {
    planStyles += '\n/* JARVIS_TRAINING_PLANS_STYLES */\n.plan-message{margin-bottom:14px;padding:11px 13px;border-radius:10px;background:rgba(163,230,53,.08);color:var(--accent,#a3e635);font-size:12px}.training-template-panel,.training-saved-plans{margin-bottom:18px}.training-template-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.training-template-card{display:flex;flex-direction:column;gap:8px;padding:16px;border:1px solid rgba(255,255,255,.09);border-radius:14px;background:rgba(255,255,255,.025)}.training-template-card h4{margin:0;font-size:16px}.training-template-card p{min-height:38px;margin:0;color:var(--muted,#98a2b3);font-size:11px;line-height:1.5}.training-plan-focuses{display:flex;flex-direction:column;gap:5px;flex:1;margin:4px 0 8px}.training-plan-focuses span{font-size:10px;color:var(--muted,#98a2b3)}.saved-training-plan{margin-top:12px}.saved-plan-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.saved-plan-heading h3{margin:4px 0;font-size:18px}.saved-plan-heading p{margin:0;color:var(--muted,#98a2b3);font-size:11px}.saved-plan-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.training-plan-day-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:16px}.training-plan-day{display:flex;flex-direction:column;gap:10px;padding:13px;border:1px solid rgba(255,255,255,.08);border-radius:12px;background:rgba(255,255,255,.02)}.training-plan-day>div:first-child{display:grid;grid-template-columns:1fr auto;gap:4px}.training-plan-day>div:first-child span{font-size:10px;color:var(--muted,#98a2b3)}.training-plan-day>div:first-child strong{grid-column:1/-1;font-size:13px}.training-plan-day>div:first-child small{grid-column:2;grid-row:1;font-size:10px;color:var(--muted,#98a2b3)}.training-plan-exercises{display:flex;flex-direction:column;gap:5px;flex:1}.training-plan-exercises span{font-size:10px;color:var(--muted,#98a2b3)}@media(max-width:900px){.training-template-grid{grid-template-columns:1fr 1fr}}@media(max-width:620px){.training-template-grid,.training-plan-day-grid{grid-template-columns:1fr}.saved-plan-heading{flex-direction:column}}';
    await writeFile(planStylePath, planStyles, 'utf8');
  }
}

{
  if (!serverSource.includes('JARVIS_TRAINING_PLANS_API')) {
    const planAnchor = "app.get('/api/plan/today'";
    const planIndex = serverSource.indexOf(planAnchor);
    if (planIndex < 0) throw new Error('Daily plan API route not found for Training Plans insertion.');
    const trainingPlanRoutes = [
      '// JARVIS_TRAINING_PLANS_API: authenticated and account-scoped training plan library.',
      'const trainingPlanSchema = new mongoose.Schema({',
      '  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true, required: true },',
      '  name: { type: String, required: true, trim: true, maxlength: 80 },',
      '  description: { type: String, trim: true, maxlength: 300, default: "" },',
      '  schedule: { type: [mongoose.Schema.Types.Mixed], default: [] },',
      '  active: { type: Boolean, default: false }',
      '}, { timestamps: true });',
      'const TrainingPlan = mongoose.models.TrainingPlan || mongoose.model("TrainingPlan", trainingPlanSchema);',
      'const normalizeTrainingPlanSchedule = (value) => (Array.isArray(value) ? value.slice(0, 7) : []).map((day, index) => ({',
      '  day: String(day.day || ("Day " + (index + 1))).trim().slice(0, 24),',
      '  focus: String(day.focus || "Training").trim().slice(0, 80),',
      '  exercises: (Array.isArray(day.exercises) ? day.exercises : []).slice(0, 15).map((exercise) => ({',
      '    name: String(exercise.name || "").trim().slice(0, 80),',
      '    muscleGroup: String(exercise.muscleGroup || "Full body").trim().slice(0, 40),',
      '    equipment: String(exercise.equipment || "Other").trim().slice(0, 40),',
      '    trackingMode: exercise.trackingMode === "cardio" ? "cardio" : "strength",',
      '    durationMinutes: Math.max(0, Math.min(600, Number(exercise.durationMinutes) || 0)),',
      '    caloriesBurned: Math.max(0, Math.min(3000, Number(exercise.caloriesBurned) || 0)),',
      '    sets: Math.max(1, Math.min(12, Number(exercise.sets) || 3)),',
      '    reps: String(exercise.reps || "8–12").trim().slice(0, 20)',
      '  }))',
      '}));',
      'app.get("/api/training-plans", async (req, res) => { const plans = await TrainingPlan.find({ user: req.user._id }).sort({ updatedAt: -1 }).lean(); res.json({ plans }); });',
      'app.post("/api/training-plans", async (req, res) => {',
      '  const body = req.body || {}; const name = String(body.name || "").trim().slice(0, 80); const schedule = normalizeTrainingPlanSchedule(body.schedule);',
      '  if (!name || !schedule.length || schedule.some((day) => !day.exercises.length || day.exercises.some((exercise) => !exercise.name))) return res.status(400).json({ message: "A plan needs a name and at least one named exercise on each scheduled day." });',
      '  const plan = await TrainingPlan.create({ user: req.user._id, name, description: String(body.description || "").slice(0, 300), schedule }); res.status(201).json({ plan });',
      '});',
      'app.patch("/api/training-plans/:id/activate", async (req, res) => {',
      '  const plan = await TrainingPlan.findOne({ _id: req.params.id, user: req.user._id }); if (!plan) return res.status(404).json({ message: "Training plan not found." });',
      '  await TrainingPlan.updateMany({ user: req.user._id }, { $set: { active: false } }); plan.active = true; await plan.save(); res.json({ plan });',
      '});',
      'app.delete("/api/training-plans/:id", async (req, res) => { const result = await TrainingPlan.deleteOne({ _id: req.params.id, user: req.user._id }); res.json({ deleted: result.deletedCount === 1 }); });',
      ''
    ].join('\n');
    serverSource = serverSource.slice(0, planIndex) + trainingPlanRoutes + '\n' + serverSource.slice(planIndex);
    serverSource = serverSource.replace('const TrainingPlan = mongoose.models.TrainingPlan || mongoose.model("TrainingPlan", trainingPlanSchema);', 'const TrainingPlan = mongoose.models.TrainingPlan || mongoose.model("TrainingPlan", trainingPlanSchema); // JARVIS_TRAINING_PLANS_API');
    await writeFile(serverPath, serverSource, 'utf8');
  }
}


// JARVIS_RECOVERY_PANEL_COPY_FIX: never leave a second workout prompt visible after logging.
{
  const appPath = 'src/App.jsx';
  let app = await readFile(appPath, 'utf8');
  if (!app.includes('JARVIS_RECOVERY_PANEL_COPY_FIX')) {
    const homeStart = app.indexOf('function HomePage(');
    const noteStart = app.indexOf('<strong>{nextAction}</strong><p>', homeStart);
    if (noteStart >= 0) {
      const noteEnd = app.indexOf('</p>', noteStart);
      if (noteEnd > noteStart) {
        const noteMarkup = '<strong>{nextAction}</strong><p>{todayWorkout ? ("You have already logged " + todayWorkout.title + " today. Prioritise a balanced meal, water, light mobility and sleep.") : latest ? ("Your last logged session: " + latest.title + ". Follow the plan that matches your recovery.") : "Log your first workout and JARVIS will learn your training history."}</p>';
        app = app.slice(0, noteStart) + noteMarkup + app.slice(noteEnd + 4);
      }
    }

    const trainStart = app.indexOf('function TrainPage(');
    const nutritionStart = app.indexOf('function NutritionPage(', trainStart);
    if (trainStart >= 0 && nutritionStart > trainStart) {
      let train = app.slice(trainStart, nutritionStart);
      const apostrophe = String.fromCharCode(39);
      const oldLabel = '<div className="eyebrow muted">TODAY' + apostrophe + 'S WORKOUT</div><h3>{plan?.title || ' + apostrophe + 'Your suggested session' + apostrophe + '}</h3>';
      const newLabel = '<div className="eyebrow muted">{todayWorkout ? "RECOVERY GUIDE" : "TODAY’S WORKOUT"}</div><h3>{todayWorkout ? "Recovery for today" : (plan?.title || "Your suggested session")}</h3>';
      if (!train.includes(oldLabel)) throw new Error('Training screen today-workout heading not found.');
      train = train.replace(oldLabel, newLabel);
      train = train.replace('<span className="status-pill"><span className="live-dot"/> READY</span>', '<span className="status-pill">{todayWorkout ? "RECOVERY" : "READY"}</span>');

      const cardioDetection = "/treadmill|elliptical|cross trainer/i";
      train = train.replace(cardioDetection, "/treadmill|elliptical|cross trainer|stationary bike|bike/i");
      app = app.slice(0, trainStart) + train + app.slice(nutritionStart);
    }

    const unsafeTimer = "useEffect(() => { if (!running) return undefined; const interval = window.setInterval(() => setRemaining((value) => { if (value <= 1) { window.clearInterval(interval); setRunning(false); return 0; } return value - 1; }), 1000); return () => window.clearInterval(interval); }, [running]);";
    const safeTimer = "useEffect(() => { if (!running) return undefined; const interval = window.setInterval(() => setRemaining((value) => Math.max(0, value - 1)), 1000); return () => window.clearInterval(interval); }, [running]); useEffect(() => { if (remaining === 0) setRunning(false); }, [remaining]);";
    if (!app.includes(unsafeTimer)) throw new Error('Rest timer interval not found.');
    app = app.replace(unsafeTimer, safeTimer);
    app = app.replace('function HomePage(', 'function HomePage(');
    app = app.replace('function TrainingPlansPage({ token, onNavigate }) { // JARVIS_TRAINING_PLANS_UI', 'function TrainingPlansPage({ token, onNavigate }) { // JARVIS_TRAINING_PLANS_UI');
    const insertion = 'function WorkoutProgression({ workouts }) {';
    if (!app.includes(insertion)) throw new Error('Progression component not found for recovery copy marker.');
    app = app.replace(insertion, '// JARVIS_RECOVERY_PANEL_COPY_FIX\n' + insertion);
    await writeFile(appPath, app, 'utf8');
  }
}

execFileSync(process.execPath, ['--check', 'server/app.js']);
console.log('Validated generated JARVIS API syntax.');
console.log('Prepared multi-user invitation registration and per-user reminder delivery.');

console.log('Prepared ' + files.length + ' application source files.');


// JARVIS_WORKOUT_SHARE_PDF: one-page local PDF export and native file sharing.
{
  const appPath = 'src/App.jsx';
  let app = await readFile(appPath, 'utf8');
  if (!app.includes('JARVIS_WORKOUT_SHARE_PDF')) {
    const helper = String.raw`
// JARVIS_WORKOUT_SHARE_PDF
function buildWorkoutSessionPdf(workout) {
  const W = 842, H = 595, ops = [];
  const clean = (v) => String(v ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim();
  const esc = (v) => clean(v).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const rgb = (c) => c.map(v => (v / 255).toFixed(3)).join(' ');
  const rect = (x,t,w,h,fill,stroke) => {
    const y = H - t - h;
    if (fill) ops.push('q '+rgb(fill)+' rg '+x+' '+y+' '+w+' '+h+' re f Q');
    if (stroke) ops.push('q '+rgb(stroke)+' RG 0.8 w '+x+' '+y+' '+w+' '+h+' re S Q');
  };
  const txt = (x,t,size,value,color=[27,37,52],bold=false) => {
    ops.push('BT /'+(bold?'F2':'F1')+' '+size.toFixed(2)+' Tf '+rgb(color)+' rg '+x.toFixed(2)+' '+(H-t-size).toFixed(2)+' Td ('+esc(value)+') Tj ET');
  };
  const rule = (x1,t,x2,color=[220,225,232]) => { const y=H-t; ops.push('q '+rgb(color)+' RG 0.6 w '+x1+' '+y+' m '+x2+' '+y+' l S Q'); };
  const n = (v) => Number(v ?? 0) || 0;
  const fmt = (v) => n(v).toLocaleString('en-IN',{maximumFractionDigits:1});
  const date = new Date(workout.date || Date.now());
  const dateLabel = Number.isNaN(date.getTime()) ? 'Date not recorded' : date.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const exercises = Array.isArray(workout.exercises) ? workout.exercises : [];
  const sets = exercises.reduce((a,e)=>a+(Array.isArray(e.sets)?e.sets.length:0),0);
  const done = exercises.reduce((a,e)=>a+(Array.isArray(e.sets)?e.sets.filter(s=>s.completed!==false).length:0),0);
  const volume = exercises.reduce((a,e)=>a+(e.sets||[]).reduce((b,s)=>b+(s.completed!==false?n(s.weight)*n(s.reps):0),0),0);
  rect(0,0,W,H,[247,249,252]);
  rect(0,0,W,104,[15,23,42]);
  rect(0,0,7,104,[163,230,53]);
  txt(38,16,8,'JARVIS FITNESS  /  TRAINING LOG',[190,205,218],true);
  txt(38,35,22,clean(workout.title || 'Workout session').slice(0,62),[255,255,255],true);
  txt(38,68,8.5,dateLabel+'  |  '+clean(workout.type || 'Training')+(workout.intensity?'  |  '+clean(workout.intensity)+' intensity':''),[203,213,225]);
  txt(714,25,13,'JARVIS',[190,242,100],true);
  txt(715,48,7.5,'FITNESS',[203,213,225],true);
  txt(715,63,6.5,'SESSION REPORT',[148,163,184]);
  const cards=[
    ['DURATION',fmt(workout.durationMinutes)+' min'],
    ['EXERCISES',String(exercises.length)],
    ['SETS DONE',done+' / '+sets],
    ['SESSION VOLUME',fmt(volume)+' kg']
  ];
  const sw=(W-76-36)/4;
  cards.forEach((c,i)=>{ const x=38+i*(sw+12); rect(x,116,sw,54,[255,255,255],[226,232,240]); txt(x+12,126,7,c[0],[100,116,139],true); txt(x+12,141,15,c[1],[15,23,42],true); });
  let top=188;
  const notes=clean(workout.notes || '');
  const noteLines=[];
  for(let rest=notes;rest.length;){ let cut=Math.min(140,rest.length); if(cut<rest.length){const p=rest.lastIndexOf(' ',cut);if(p>40)cut=p;} noteLines.push(rest.slice(0,cut)); rest=rest.slice(cut).trim(); }
  if(noteLines.length){
    const h=20+noteLines.length*9;
    rect(38,top,W-76,h,[255,255,255],[226,232,240]);
    txt(50,top+6,7,'SESSION NOTES',[100,116,139],true);
    noteLines.forEach((line,i)=>txt(50,top+18+i*9,7,line,[51,65,85]));
    top+=h+12;
  }
  const blocks=exercises.map((e,i)=>{
    const cardio=e.trackingMode==='cardio'||e.muscleGroup==='Cardio'||/treadmill|elliptical|cross trainer|stationary bike/i.test((e.name||'')+' '+(e.equipment||''));
    const ss=Array.isArray(e.sets)?e.sets:[];
    const lines=[{kind:'title',text:String(i+1).padStart(2,'0')+'  '+clean(e.name||'Exercise')+'  |  '+fmt(ss.reduce((a,s)=>a+(s.completed!==false?n(s.weight)*n(s.reps):0),0))+' kg'},
      {kind:'meta',text:clean(e.muscleGroup||'')+'  /  '+clean(e.equipment||'')}];
    if(cardio) lines.push({kind:'set',text:'CARDIO  |  '+fmt(e.durationMinutes)+' min  |  '+fmt(e.caloriesBurned)+' kcal burned'});
    else if(ss.length) ss.forEach((s,j)=>lines.push({kind:'set',text:'SET '+(j+1)+'  '+clean(s.setType||'Working')+'  |  '+fmt(s.weight)+' kg x '+fmt(s.reps)+' reps'+(s.rpe==null?'':'  | RPE '+clean(s.rpe))+'  |  '+(s.completed===false?'NOT DONE':'DONE')}));
    else lines.push({kind:'set',text:'No sets recorded'});
    return {lines};
  });
  const cols=[[],[]], heights=[0,0];
  blocks.forEach(b=>{const k=heights[0]<=heights[1]?0:1;cols[k].push(b);heights[k]+=b.lines.length+0.5;});
  const footer=570, available=Math.max(20,footer-top), maxRows=Math.max(1,...heights);
  const lh=Math.max(3.6,Math.min(11,available/maxRows)), cw=(W-76-18)/2, xs=[38,38+cw+18];
  cols.forEach((col,k)=>{let y=top; col.forEach(b=>{
    const bh=lh*(b.lines.length+0.5); rect(xs[k],y,cw,bh,[255,255,255],[232,237,243]);
    b.lines.forEach(line=>{
      if(line.kind==='title'){rect(xs[k],y,3,lh*1.08,[163,230,53]);txt(xs[k]+10,y+lh*.08,Math.max(3.2,lh*.78),line.text.slice(0,100),[15,23,42],true);y+=lh*1.12;}
      else if(line.kind==='meta'){txt(xs[k]+10,y,Math.max(3,lh*.62),line.text.slice(0,105),[100,116,139]);y+=lh*.84;}
      else {txt(xs[k]+10,y,Math.max(3,lh*.66),line.text.slice(0,110),[51,65,85]);y+=lh*.92;}
    }); y+=lh*.42;
  });});
  rule(38,563,W-38,[203,213,225]);
  txt(38,573,6.5,'RECORDED WITH JARVIS FITNESS  |  KEEP SHOWING UP.',[100,116,139],true);
  txt(706,573,6.5,'WORKOUT SUMMARY',[100,116,139],true);
  const stream=ops.join('\n'), objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'
  ];
  let pdf='%PDF-1.4\n'; const offsets=[0];
  objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});
  const xref=pdf.length; pdf+='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n';
  offsets.slice(1).forEach(v=>pdf+=String(v).padStart(10,'0')+' 00000 n \n');
  pdf+='trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
  return new Blob([pdf],{type:'application/pdf'});
}
`;
    const helperAnchor = 'function WorkoutHistoryPage(';
    if (!app.includes(helperAnchor)) throw new Error('Workout history component missing.');
    app = app.replace(helperAnchor, helper + '\n' + helperAnchor);
    const stateAnchor = '  const setDone = workoutCompletedSetCount(selectedWorkout);\n';
    const handler = String.raw`  const setDone = workoutCompletedSetCount(selectedWorkout);
  const [sharingWorkout,setSharingWorkout]=useState(false);
  const [shareFeedback,setShareFeedback]=useState('');
  const handleShareWorkout=async()=>{
    if(!selectedWorkout||sharingWorkout)return;
    setSharingWorkout(true);setShareFeedback('');
    let file=null;
    const saveFile=(f)=>{
      const url=URL.createObjectURL(f),a=document.createElement('a');
      a.href=url;a.download=f.name;a.style.display='none';document.body.appendChild(a);a.click();a.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),30000);
    };
    try{
      const slug=String(selectedWorkout.title||'workout-session').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'workout-session';
      const date=new Date(selectedWorkout.date||Date.now()),stamp=Number.isNaN(date.getTime())?'session':date.toISOString().slice(0,10);
      file=new File([buildWorkoutSessionPdf(selectedWorkout)],'JARVIS-'+slug+'-'+stamp+'.pdf',{type:'application/pdf'});
      const shareData={files:[file],title:'JARVIS Fitness workout',text:'My workout session from JARVIS Fitness.'};
      if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
        await navigator.share(shareData);setShareFeedback('Workout PDF is ready to share.');
      }else{saveFile(file);setShareFeedback('PDF downloaded. Attach it to your chat with Rakshu.');}
    }catch(error){
      if(error?.name==='AbortError')setShareFeedback('Sharing cancelled.');
      else if(file){saveFile(file);setShareFeedback('PDF downloaded. You can now send it to Rakshu.');}
      else setShareFeedback('Could not create the PDF. Please try again.');
    }finally{setSharingWorkout(false);}
  };
`;
    if (!app.includes(stateAnchor)) throw new Error('Workout history state anchor missing.');
    app=app.replace(stateAnchor,handler);
    const iconAnchor='<span className="history-detail-icon"><Dumbbell size={22}/></span></div>';
    const shareAction='<div className="history-detail-actions"><button type="button" className="btn primary small workout-share-button" onClick={handleShareWorkout} disabled={sharingWorkout}>{sharingWorkout?"Creating PDF...":"Share workout"}</button><span className="history-detail-icon"><Dumbbell size={22}/></span></div></div>';
    if(!app.includes(iconAnchor))throw new Error('Workout detail heading anchor missing.');
    app=app.replace(iconAnchor,shareAction);
    const notesAnchor='        <div className="history-exercise-list">';
    const feedback='        {shareFeedback && <p className="workout-share-feedback" role="status">{shareFeedback}</p>}\n'+notesAnchor;
    if(!app.includes(notesAnchor))throw new Error('Workout detail exercise list anchor missing.');
    app=app.replace(notesAnchor,feedback);
    await writeFile(appPath,app,'utf8');
  }
  const stylePath='src/styles.css';
  let styles=await readFile(stylePath,'utf8');
  if(!styles.includes('JARVIS_WORKOUT_SHARE_PDF_STYLES')){
    styles+=`
/* JARVIS_WORKOUT_SHARE_PDF_STYLES */
.history-detail-actions{display:flex;align-items:center;gap:10px;flex:0 0 auto}
.workout-share-button{white-space:nowrap;min-height:38px;padding:0 14px!important;box-shadow:0 8px 22px rgba(163,230,53,.12)}
.workout-share-feedback{margin:-3px 0 0;color:var(--muted,#98a2b3);font-size:11px;line-height:1.5}
@media(max-width:620px){.history-detail-title-row{align-items:center}.history-detail-actions{gap:7px}.workout-share-button{min-height:35px;padding:0 10px!important;font-size:11px}.history-detail-icon{width:36px;height:36px;flex-basis:36px}}
`;
    await writeFile(stylePath,styles,'utf8');
  }
}


// JARVIS_WORKOUT_SHARE_PDF_PORTRAIT_THEME: replace the generated PDF layout with branded A4 portrait output.
{
  const appPath = 'src/App.jsx';
  let app = await readFile(appPath, 'utf8');
  const start = app.indexOf('function buildWorkoutSessionPdf(workout) {');
  const end = app.indexOf('\n}\n', start);
  if (start < 0 || end < 0) throw new Error('Workout PDF builder not found for portrait theme patch.');
  const portraitHelper = "function buildWorkoutSessionPdf(workout) {\n  const W = 595, H = 842, ops = [];\n  const C = {\n    bg: [11, 16, 12], header: [17, 26, 19], panel: [20, 30, 22],\n    panelAlt: [25, 37, 27], border: [47, 64, 48],\n    lime: [196, 240, 93], white: [242, 246, 237],\n    muted: [157, 171, 151], soft: [195, 205, 190], dark: [18, 27, 20],\n    row: [28, 41, 30], rowAlt: [23, 34, 25]\n  };\n  const clean = (v) => String(v ?? '').normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^\\x20-\\x7e]/g, ' ').replace(/\\s+/g, ' ').trim();\n  const esc = (v) => clean(v).replace(/\\\\/g, '\\\\\\\\').replace(/\\(/g, '\\\\(').replace(/\\)/g, '\\\\)');\n  const rgb = (c) => c.map(v => (v / 255).toFixed(3)).join(' ');\n  const rect = (x, t, w, h, fill, stroke) => {\n    const y = H - t - h;\n    if (fill) ops.push('q ' + rgb(fill) + ' rg ' + x + ' ' + y + ' ' + w + ' ' + h + ' re f Q');\n    if (stroke) ops.push('q ' + rgb(stroke) + ' RG 0.65 w ' + x + ' ' + y + ' ' + w + ' ' + h + ' re S Q');\n  };\n  const txt = (x, t, size, value, color = C.white, bold = false) => {\n    ops.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + size.toFixed(2) + ' Tf ' + rgb(color) + ' rg ' + x.toFixed(2) + ' ' + (H - t - size).toFixed(2) + ' Td (' + esc(value) + ') Tj ET');\n  };\n  const txtRight = (edge, t, size, value, color = C.white, bold = false) => {\n    const label = clean(value);\n    txt(edge - label.length * size * 0.52, t, size, label, color, bold);\n  };\n  const rule = (x1, t, x2, color = C.border) => {\n    const y = H - t;\n    ops.push('q ' + rgb(color) + ' RG 0.65 w ' + x1 + ' ' + y + ' m ' + x2 + ' ' + y + ' l S Q');\n  };\n  const n = (v) => Number(v ?? 0) || 0;\n  const fmt = (v) => n(v).toLocaleString('en-IN', { maximumFractionDigits: 1 });\n  const wrap = (value, max = 126) => {\n    const words = clean(value).split(' ').filter(Boolean), lines = [];\n    let line = '';\n    words.forEach(word => {\n      if (!line) line = word;\n      else if ((line + ' ' + word).length <= max) line += ' ' + word;\n      else { lines.push(line); line = word; }\n    });\n    if (line) lines.push(line);\n    return lines.length ? lines : [''];\n  };\n  const date = new Date(workout.date || Date.now());\n  const dateLabel = Number.isNaN(date.getTime()) ? 'Date not recorded' : date.toLocaleDateString('en-IN', {\n    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'\n  });\n  const title = clean(workout.title || 'Workout session');\n  const type = clean(workout.type || 'Training');\n  const exercises = Array.isArray(workout.exercises) ? workout.exercises : [];\n  const isCardio = (e) => e.trackingMode === 'cardio' || e.muscleGroup === 'Cardio' ||\n    /treadmill|elliptical|cross trainer|stationary bike/i.test((e.name || '') + ' ' + (e.equipment || ''));\n  const totalSets = exercises.reduce((sum, e) => sum + (Array.isArray(e.sets) ? e.sets.length : 0), 0);\n  const completedSets = exercises.reduce((sum, e) => sum + (Array.isArray(e.sets) ? e.sets.filter(s => s.completed !== false).length : 0), 0);\n  const volume = exercises.reduce((sum, e) => sum + (Array.isArray(e.sets) ? e.sets.reduce((sub, s) => sub + (s.completed !== false ? n(s.weight) * n(s.reps) : 0), 0) : 0), 0);\n  const cardioCalories = exercises.reduce((sum, e) => sum + (isCardio(e) ? n(e.caloriesBurned) : 0), 0);\n\n  // Branded header: dark forest surface, signature JARVIS lime accent and compact metadata.\n  rect(0, 0, W, H, C.bg);\n  rect(24, 24, 547, 112, C.header, C.border);\n  rect(24, 24, 4, 112, C.lime);\n  rect(42, 38, 34, 34, C.lime);\n  txt(52, 40, 22, 'J', C.dark, true);\n  txt(88, 39, 7.2, 'JARVIS  /  FITNESS OS', C.lime, true);\n  txt(88, 56, 20, title.slice(0, 42), C.white, true);\n  txt(88, 88, 7.1, dateLabel + '  |  ' + type, C.soft);\n  const detailMeta = [workout.intensity ? clean(workout.intensity) + ' intensity' : '', workout.energy ? clean(workout.energy) + ' energy' : ''].filter(Boolean).join('  |  ');\n  if (detailMeta) txt(88, 105, 6.8, detailMeta.slice(0, 70), C.muted);\n  txtRight(552, 45, 6.5, 'TRAINING LOG', C.muted, true);\n  txtRight(552, 59, 8.2, 'SESSION', C.lime, true);\n  rect(521, 83, 31, 31, C.panelAlt, C.border);\n  txt(528, 91, 15, String(exercises.length).padStart(2, '0'), C.lime, true);\n\n  // Four compact metric tiles mirror the app's dashboard cards.\n  const cards = [\n    ['DURATION', n(workout.durationMinutes) ? fmt(workout.durationMinutes) + ' min' : '—'],\n    ['EXERCISES', String(exercises.length)],\n    ['SETS DONE', completedSets + ' / ' + totalSets],\n    ['VOLUME', fmt(volume) + ' kg']\n  ];\n  const cardGap = 8, cardW = (547 - cardGap * 3) / 4;\n  cards.forEach((card, i) => {\n    const x = 24 + i * (cardW + cardGap);\n    rect(x, 148, cardW, 59, C.panel, C.border);\n    rect(x, 148, cardW, 2, C.lime);\n    txt(x + 10, 160, 6.2, card[0], C.muted, true);\n    txt(x + 10, 177, 13.2, card[1], C.white, true);\n  });\n  if (cardioCalories > 0) txtRight(570, 213, 6.2, 'CARDIO  ' + fmt(cardioCalories) + ' KCAL', C.lime, true);\n\n  let top = cardioCalories > 0 ? 228 : 220;\n  const notesLines = wrap(workout.notes || '', 124);\n  if (workout.notes && clean(workout.notes)) {\n    const noteH = 20 + notesLines.length * 8;\n    rect(24, top, 547, noteH, C.panel, C.border);\n    rect(24, top, 3, noteH, C.lime);\n    txt(38, top + 6, 6.4, 'SESSION NOTES', C.lime, true);\n    notesLines.forEach((line, i) => txt(38, top + 17 + i * 8, 6.5, line, C.soft));\n    top += noteH + 12;\n  }\n\n  txt(24, top, 7, 'SESSION BREAKDOWN', C.lime, true);\n  txtRight(570, top, 6.3, exercises.length + ' EXERCISES  /  ' + totalSets + ' SETS', C.muted, true);\n  top += 16;\n\n  const blocks = exercises.map((exercise, index) => {\n    const cardio = isCardio(exercise);\n    const sets = Array.isArray(exercise.sets) ? exercise.sets : [];\n    const exerciseVolume = sets.reduce((sum, set) => sum + (set.completed !== false ? n(set.weight) * n(set.reps) : 0), 0);\n    const rows = cardio\n      ? [{ set: 'CARDIO', type: 'TIME + ENERGY', detail: fmt(exercise.durationMinutes) + ' min  /  ' + fmt(exercise.caloriesBurned) + ' kcal burned', rpe: '', status: 'LOGGED', done: true }]\n      : sets.length\n        ? sets.map((set, setIndex) => ({\n            set: String(setIndex + 1).padStart(2, '0'),\n            type: clean(set.setType || 'Working'),\n            detail: fmt(set.weight) + ' kg  x  ' + fmt(set.reps) + ' reps',\n            rpe: set.rpe == null || set.rpe === '' ? '' : 'RPE ' + clean(set.rpe),\n            status: set.completed === false ? 'NOT DONE' : set.completed === true ? 'DONE' : 'RECORDED',\n            done: set.completed !== false\n          }))\n        : [{ set: '—', type: 'NO SETS', detail: 'No sets recorded', rpe: '', status: '—', done: false }];\n    return {\n      number: String(index + 1).padStart(2, '0'),\n      name: clean(exercise.name || ('Exercise ' + (index + 1))),\n      meta: [clean(exercise.muscleGroup || 'Muscle group not recorded'), clean(exercise.equipment || 'Equipment not recorded')].filter(Boolean).join('  /  '),\n      volume: cardio ? 'CARDIO' : fmt(exerciseVolume) + ' kg',\n      rows\n    };\n  });\n\n  const rowCount = blocks.reduce((sum, block) => sum + block.rows.length, 0);\n  const gap = 5;\n  const fixedHeight = blocks.length * 30 + Math.max(0, blocks.length - 1) * gap;\n  const availableHeight = Math.max(24, 812 - top);\n  const rowH = rowCount ? Math.max(3.2, Math.min(10.5, (availableHeight - fixedHeight) / rowCount)) : 9;\n  const rowFont = Math.max(3.4, Math.min(7.3, rowH * 0.68));\n\n  blocks.forEach((block) => {\n    const x = 24, w = 547, cardH = 30 + block.rows.length * rowH;\n    rect(x, top, w, cardH, C.panel, C.border);\n    rect(x, top, 3, cardH, C.lime);\n    txt(x + 12, top + 5, 6.1, block.number, C.lime, true);\n    txt(x + 31, top + 4, Math.max(6.1, Math.min(8.3, rowH * 0.78)), block.name.slice(0, 62), C.white, true);\n    txtRight(x + w - 12, top + 6, 6.6, block.volume, block.volume === 'CARDIO' ? C.lime : C.soft, true);\n    txt(x + 31, top + 17, 5.8, block.meta.slice(0, 112), C.muted);\n    block.rows.forEach((row, rowIndex) => {\n      const y = top + 26 + rowIndex * rowH;\n      if (rowIndex % 2 === 0) rect(x + 8, y, w - 16, rowH, C.row);\n      const setSize = Math.min(rowFont, 6.8);\n      txt(x + 14, y + Math.max(0.4, (rowH - setSize) / 2), setSize, row.set, C.lime, true);\n      txt(x + 42, y + Math.max(0.4, (rowH - setSize) / 2), setSize, row.type.slice(0, 18), C.muted);\n      txt(x + 150, y + Math.max(0.4, (rowH - setSize) / 2), setSize, row.detail.slice(0, 48), C.white, true);\n      if (row.rpe) txt(x + 380, y + Math.max(0.4, (rowH - setSize) / 2), setSize, row.rpe, C.soft);\n      txtRight(x + w - 18, y + Math.max(0.4, (rowH - setSize) / 2), setSize, row.status, row.done ? C.lime : C.muted, true);\n    });\n    top += cardH + gap;\n  });\n\n  // Footer mirrors the understated app typography and keeps the page edge clean.\n  rule(24, 817, 571, C.border);\n  txt(24, 824, 6, 'JARVIS FITNESS OS  /  TRAIN WITH INTENT. RECOVER WITH PURPOSE.', C.muted, true);\n  txtRight(570, 824, 6, 'WORKOUT SUMMARY', C.lime, true);\n\n  const stream = ops.join('\\n');\n  const objects = [\n    '<< /Type /Catalog /Pages 2 0 R >>',\n    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',\n    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',\n    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',\n    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',\n    '<< /Length ' + stream.length + ' >>\\nstream\\n' + stream + '\\nendstream'\n  ];\n  let pdf = '%PDF-1.4\\n';\n  const offsets = [0];\n  objects.forEach((object, index) => {\n    offsets.push(pdf.length);\n    pdf += (index + 1) + ' 0 obj\\n' + object + '\\nendobj\\n';\n  });\n  const xref = pdf.length;\n  pdf += 'xref\\n0 ' + (objects.length + 1) + '\\n0000000000 65535 f \\n';\n  offsets.slice(1).forEach(offset => { pdf += String(offset).padStart(10, '0') + ' 00000 n \\n'; });\n  pdf += 'trailer\\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\\nstartxref\\n' + xref + '\\n%%EOF';\n  return new Blob([pdf], { type: 'application/pdf' });\n}";
  app = app.slice(0, start) + '// JARVIS_WORKOUT_SHARE_PDF_PORTRAIT_THEME\n' + portraitHelper + app.slice(end + 2);
  await writeFile(appPath, app, 'utf8');
}



// JARVIS_WORKOUT_SHARE_STUDIO: add PDF and social-image choices to the workout share flow.
{
  const appPath = 'src/App.jsx';
  let app = await readFile(appPath, 'utf8');
  const helperAnchor = 'function WorkoutHistoryPage(';
  if (!app.includes('function buildWorkoutShareCard(workout) {')) {
    if (!app.includes(helperAnchor)) throw new Error('Workout history component missing for Share Studio.');
    app = app.replace(helperAnchor, "async function buildWorkoutShareCard(workout) {\n  const width = 1080, height = 1350, canvas = document.createElement('canvas');\n  canvas.width = width; canvas.height = height;\n  const ctx = canvas.getContext('2d');\n  if (!ctx) throw new Error('Could not create the workout share image.');\n  const P = { bg:'#0b100c', panel:'#141e16', panelAlt:'#19251b', border:'#304031', lime:'#c4f05d', white:'#f2f6ed', muted:'#9dab97', soft:'#c3cdbf' };\n  const rounded = (x,y,w,h,r,fill,stroke) => {\n    ctx.beginPath(); ctx.roundRect(x,y,w,h,r);\n    if(fill){ctx.fillStyle=fill;ctx.fill();}\n    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}\n  };\n  const text = (value,x,y,size,color,weight=500,maxWidth) => {\n    ctx.font=weight+' '+size+'px Inter,ui-sans-serif,system-ui,-apple-system,sans-serif';\n    ctx.fillStyle=color;ctx.textBaseline='alphabetic';ctx.fillText(String(value??''),x,y,maxWidth);\n  };\n  const num = v => Number(v??0)||0;\n  const fmt = v => num(v).toLocaleString('en-IN',{maximumFractionDigits:1});\n  const isCardio = e => e.trackingMode==='cardio'||e.muscleGroup==='Cardio'||/treadmill|elliptical|cross trainer|stationary bike/i.test((e.name||'')+' '+(e.equipment||''));\n  const exercises=Array.isArray(workout.exercises)?workout.exercises:[];\n  const totalSets=exercises.reduce((s,e)=>s+(Array.isArray(e.sets)?e.sets.length:0),0);\n  const done=exercises.reduce((s,e)=>s+(Array.isArray(e.sets)?e.sets.filter(x=>x.completed!==false).length:0),0);\n  const volume=exercises.reduce((s,e)=>s+(Array.isArray(e.sets)?e.sets.reduce((a,x)=>a+(x.completed!==false?num(x.weight)*num(x.reps):0),0):0),0);\n  const calories=exercises.reduce((s,e)=>s+(isCardio(e)?num(e.caloriesBurned):0),0);\n  const date=new Date(workout.date||Date.now());\n  const dateLabel=Number.isNaN(date.getTime())?'DATE NOT RECORDED':date.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).toUpperCase();\n\n  const bg=ctx.createLinearGradient(0,0,width,height);\n  bg.addColorStop(0,'#111a12');bg.addColorStop(.55,P.bg);bg.addColorStop(1,'#101910');\n  ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);\n  const glow=ctx.createRadialGradient(900,60,20,900,60,600);\n  glow.addColorStop(0,'rgba(196,240,93,.15)');glow.addColorStop(1,'rgba(196,240,93,0)');\n  ctx.fillStyle=glow;ctx.fillRect(0,0,width,650);\n  rounded(54,54,972,1242,34,null,P.border);\n  rounded(84,88,68,68,20,P.lime);text('J',106,137,44,'#172013',800);\n  text('JARVIS',178,112,24,P.white,800);text('FITNESS OS  /  TRAINING LOG',180,145,14,P.lime,700);\n  rounded(824,99,158,40,20,P.panelAlt,P.border);text('WORKOUT REPORT',844,125,12,P.soft,700);\n\n  text(String(workout.title||'Workout session').toUpperCase().slice(0,38),86,245,49,P.white,800,900);\n  text(dateLabel+'  ·  '+String(workout.type||'TRAINING').toUpperCase(),88,290,17,P.muted,600,900);\n  const meta=[workout.intensity?String(workout.intensity).toUpperCase()+' INTENSITY':'',workout.energy?String(workout.energy).toUpperCase()+' ENERGY':''].filter(Boolean).join('  ·  ');\n  if(meta)text(meta,88,322,14,P.soft,600,900);\n  rounded(86,351,908,3,2,'#3b4e32');rounded(86,351,180,3,2,P.lime);\n\n  const metrics=[\n    ['DURATION',num(workout.durationMinutes)?fmt(workout.durationMinutes)+' MIN':'—'],\n    ['EXERCISES',String(exercises.length)],\n    ['SETS COMPLETED',done+' / '+totalSets],\n    ['SESSION VOLUME',fmt(volume)+' KG']\n  ];\n  const mw=441,mh=100,mg=22;\n  metrics.forEach((m,i)=>{\n    const x=86+(i%2)*(mw+mg),y=382+Math.floor(i/2)*(mh+16);\n    rounded(x,y,mw,mh,20,P.panel,P.border);rounded(x,y,5,mh,2,P.lime);\n    text(m[0],x+24,y+35,14,P.muted,700);text(m[1],x+24,y+75,31,P.white,800);\n  });\n  if(calories>0){rounded(726,619,268,36,'#1c2a1a','#465b35');text('CARDIO  ·  '+fmt(calories)+' KCAL',747,643,14,P.lime,700);}\n\n  text('SESSION BREAKDOWN',88,687,16,P.lime,800);\n  text(exercises.length+' EXERCISES  /  '+totalSets+' SETS RECORDED',88,715,12,P.muted,600);\n  const visible=exercises.slice(0,8),rowTop=744,rowGap=9;\n  const rowH=Math.min(69,Math.max(48,(410-Math.max(0,visible.length-1)*rowGap)/Math.max(1,visible.length)));\n  visible.forEach((e,i)=>{\n    const y=rowTop+i*(rowH+rowGap);\n    rounded(86,y,908,rowH,15,i%2===0?P.panelAlt:P.panel,P.border);\n    rounded(102,y+11,39,39,12,'#26351e');text(String(i+1).padStart(2,'0'),109,y+37,14,P.lime,800);\n    text(String(e.name||('Exercise '+(i+1))).toUpperCase().slice(0,34),162,y+27,17,P.white,800,580);\n    text(String(e.muscleGroup||(isCardio(e)?'CARDIO':'STRENGTH')).toUpperCase(),162,y+49,11,P.muted,600,580);\n    let detail='';\n    if(isCardio(e))detail=fmt(e.durationMinutes)+' MIN  ·  '+fmt(e.caloriesBurned)+' KCAL';\n    else{\n      const sets=Array.isArray(e.sets)?e.sets:[];\n      const sample=sets.slice(0,3).map(s=>fmt(s.weight)+' KG × '+fmt(s.reps)).join('  ·  ');\n      detail=sets.length+' SETS'+(sample?'  ·  '+sample:'')+(sets.length>3?'  ·  +'+(sets.length-3)+' MORE':'');\n    }\n    text(detail,760,y+36,12,P.soft,600,210);\n  });\n  if(exercises.length>8){\n    const y=rowTop+visible.length*(rowH+rowGap)-rowGap+4;\n    text('+'+(exercises.length-8)+' MORE EXERCISES  ·  FULL SET-BY-SET DETAILS IN THE PDF',104,y,11,P.lime,700,860);\n  }\n  if(workout.notes){\n    rounded(86,1178,908,62,15,P.panel,P.border);\n    text('SESSION NOTE',106,1200,11,P.lime,700);\n    text(String(workout.notes).replace(/\\s+/g,' ').slice(0,116),106,1224,13,P.soft,500,860);\n  }\n  rounded(86,1253,908,2,2,P.border);\n  text('TRAIN WITH INTENT. RECOVER WITH PURPOSE.',88,1281,13,P.muted,700);\n  text('JARVIS FITNESS OS',822,1281,13,P.lime,800);\n  return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not export the workout image.')),'image/png'));\n}" + '\n\n' + helperAnchor);
  }
  const stateAnchor = "  const [sharingWorkout,setSharingWorkout]=useState(false);\n";
  if (!app.includes('const [shareStudioOpen,setShareStudioOpen]=useState(false);')) {
    if (!app.includes(stateAnchor)) throw new Error('Workout share state anchor missing.');
    app = app.replace(stateAnchor, stateAnchor + "  const [shareStudioOpen,setShareStudioOpen]=useState(false);\n");
  }
  const handlerStart = app.indexOf('  const handleShareWorkout=async()=>{');
  const handlerEnd = app.indexOf('\n  };', handlerStart);
  if (handlerStart < 0 || handlerEnd < 0) throw new Error('Existing workout share handler not found.');
  app = app.slice(0, handlerStart) + "  const handleShareWorkout=async(format='pdf')=>{\n    if(!selectedWorkout||sharingWorkout)return;\n    setSharingWorkout(true);setShareStudioOpen(false);setShareFeedback('');\n    let file=null;\n    const saveFile=(targetFile)=>{\n      const url=URL.createObjectURL(targetFile),a=document.createElement('a');\n      a.href=url;a.download=targetFile.name;a.style.display='none';document.body.appendChild(a);a.click();a.remove();\n      window.setTimeout(()=>URL.revokeObjectURL(url),30000);\n    };\n    try{\n      const slug=String(selectedWorkout.title||'workout-session').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'workout-session';\n      const date=new Date(selectedWorkout.date||Date.now()),stamp=Number.isNaN(date.getTime())?'session':date.toISOString().slice(0,10);\n      const isImage=format==='image',blob=isImage?await buildWorkoutShareCard(selectedWorkout):buildWorkoutSessionPdf(selectedWorkout);\n      const extension=isImage?'png':'pdf',mime=isImage?'image/png':'application/pdf';\n      file=new File([blob],'JARVIS-'+slug+'-'+stamp+'.'+extension,{type:mime});\n      const data={files:[file],title:'JARVIS Fitness workout',text:'My workout session from JARVIS Fitness.'};\n      if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){\n        await navigator.share(data);setShareFeedback(isImage?'Workout card is ready to share.':'Workout PDF is ready to share.');\n      }else{\n        saveFile(file);setShareFeedback(isImage?'Workout card downloaded. Share it with your friends.':'PDF downloaded. Attach it to your chat with Rakshu.');\n      }\n    }catch(error){\n      if(error?.name==='AbortError')setShareFeedback('Sharing cancelled.');\n      else if(file){saveFile(file);setShareFeedback((format==='image'?'Workout card':'PDF')+' downloaded. You can share it now.');}\n      else setShareFeedback('Could not create the share file. Please try again.');\n    }finally{setSharingWorkout(false);}\n  };" + app.slice(handlerEnd + 5);
  const oldButton = 'onClick={handleShareWorkout} disabled={sharingWorkout}>{sharingWorkout?"Creating PDF...":"Share workout"}</button>';
  const newButton = 'onClick={()=>setShareStudioOpen(true)} disabled={sharingWorkout}>{sharingWorkout?"Preparing...":"Share workout"}</button>';
  if (app.includes(oldButton)) app = app.replace(oldButton, newButton);
  const feedbackAnchor = '        {shareFeedback && <p className="workout-share-feedback" role="status">{shareFeedback}</p>}';
  const studio = "        {shareStudioOpen && <div className=\"workout-share-overlay\" onClick={()=>setShareStudioOpen(false)}>\n          <div className=\"workout-share-dialog\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"workout-share-title\" onClick={(event)=>event.stopPropagation()}>\n            <div className=\"workout-share-dialog-head\">\n              <div><span className=\"eyebrow muted\">SESSION EXPORT</span><h3 id=\"workout-share-title\">Choose your format</h3><p>One workout. Two ways to share.</p></div>\n              <button type=\"button\" className=\"workout-share-close\" aria-label=\"Close share options\" onClick={()=>setShareStudioOpen(false)}>×</button>\n            </div>\n            <button type=\"button\" className=\"workout-share-option\" onClick={()=>handleShareWorkout('pdf')} disabled={sharingWorkout}>\n              <span className=\"workout-share-option-mark\">PDF</span>\n              <span className=\"workout-share-option-copy\"><strong>Detailed workout PDF</strong><small>A4 portrait · Every exercise and recorded set</small></span>\n              <span className=\"workout-share-option-arrow\">→</span>\n            </button>\n            <button type=\"button\" className=\"workout-share-option\" onClick={()=>handleShareWorkout('image')} disabled={sharingWorkout}>\n              <span className=\"workout-share-option-mark image\">IMG</span>\n              <span className=\"workout-share-option-copy\"><strong>Social workout card</strong><small>Branded 4:5 image · Ready for WhatsApp and Instagram</small></span>\n              <span className=\"workout-share-option-arrow\">→</span>\n            </button>\n            <div className=\"workout-share-dialog-foot\"><span>Generated on your device</span><button type=\"button\" onClick={()=>setShareStudioOpen(false)}>Cancel</button></div>\n          </div>\n        </div>}\n";
  if (!app.includes('workout-share-dialog"')) {
    if (!app.includes(feedbackAnchor)) throw new Error('Workout share feedback anchor missing.');
    app = app.replace(feedbackAnchor, studio + feedbackAnchor);
  }
  if (!app.includes('onClick={()=>setShareStudioOpen(true)}')) throw new Error('Share button is not connected to Share Studio.');
  if (!app.includes("handleShareWorkout('pdf')") || !app.includes("handleShareWorkout('image')")) throw new Error('Both share formats are required.');
  if (!app.includes('function buildWorkoutShareCard(workout)')) throw new Error('Social card renderer was not injected.');
  await writeFile(appPath, app, 'utf8');

  const stylePath = 'src/styles.css';
  let styles = await readFile(stylePath, 'utf8');
  if (!styles.includes('JARVIS_WORKOUT_SHARE_STUDIO_STYLES')) {
    styles += "\n/* JARVIS_WORKOUT_SHARE_STUDIO_STYLES */\n.workout-share-overlay{position:fixed;inset:0;z-index:1200;display:grid;place-items:center;padding:22px;background:rgba(4,9,5,.78);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}\n.workout-share-dialog{width:min(520px,100%);padding:25px;border-radius:23px;background:linear-gradient(145deg,#172119,#0e150f);border:1px solid rgba(196,240,93,.2);box-shadow:0 28px 90px rgba(0,0,0,.52)}\n.workout-share-dialog-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin-bottom:20px}\n.workout-share-dialog-head h3{margin:8px 0 5px;color:#f2f6ed;font-size:22px;letter-spacing:-.04em}\n.workout-share-dialog-head p{margin:0;color:#9dab97;font-size:12px}\n.workout-share-close{width:34px;height:34px;flex:0 0 34px;border-radius:50%;border:1px solid #344536;background:#1b281d;color:#c4f05d;font-size:23px;line-height:1;cursor:pointer}\n.workout-share-option{display:flex;align-items:center;gap:14px;width:100%;min-height:82px;margin:10px 0;padding:13px 15px;border:1px solid #344536;border-radius:16px;background:#131d15;color:#f2f6ed;text-align:left;cursor:pointer;transition:border-color .18s ease,transform .18s ease,background .18s ease}\n.workout-share-option:hover{border-color:rgba(196,240,93,.65);background:#1a281b;transform:translateY(-1px)}\n.workout-share-option:disabled{opacity:.55;cursor:wait;transform:none}\n.workout-share-option-mark{display:grid;place-items:center;width:48px;height:48px;flex:0 0 48px;border-radius:14px;background:rgba(196,240,93,.13);color:#c4f05d;font-size:12px;font-weight:850;letter-spacing:.06em}\n.workout-share-option-mark.image{background:rgba(196,240,93,.09);border:1px solid rgba(196,240,93,.23)}\n.workout-share-option-copy{display:grid;gap:5px;min-width:0}\n.workout-share-option-copy strong{font-size:13px;font-weight:750}\n.workout-share-option-copy small{color:#9dab97;font-size:11px;line-height:1.4}\n.workout-share-option-arrow{margin-left:auto;color:#c4f05d;font-size:22px}\n.workout-share-dialog-foot{display:flex;align-items:center;justify-content:space-between;margin-top:18px;padding-top:15px;border-top:1px solid #2b392d;color:#84917f;font-size:10px}\n.workout-share-dialog-foot button{border:0;background:transparent;color:#c4f05d;font-size:11px;font-weight:700;cursor:pointer}\n@media(max-width:620px){.workout-share-overlay{padding:14px;align-items:end}.workout-share-dialog{padding:20px 17px 17px;border-radius:22px 22px 16px 16px}.workout-share-dialog-head h3{font-size:20px}.workout-share-option{min-height:76px;padding:11px 10px;gap:10px}.workout-share-option-copy small{font-size:10px}}\n";
    await writeFile(stylePath, styles, 'utf8');
  }
}

// JARVIS_SMART_NUTRITION: apply catalogue-driven nutrition and progression patches after source generation.
await import('./nutrition-enhancements.mjs');

// Load the social card theme picker and historical set editor after source generation.
await import('./workout-history-enhancements.mjs');
