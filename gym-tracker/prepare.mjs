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


// JARVIS_TEMP_SOURCE_INSPECTION
{
  const source = await readFile('src/App.jsx', 'utf8');
  const lines = source.split('\n');
  console.log('JARVIS_SOURCE_FUNCTIONS', lines.map((line, index) => /^\s*(export\s+)?(async\s+)?function\s+|^\s*const\s+[A-Z][A-Za-z0-9_]*\s*=\s*\(/.test(line) ? `${index + 1}: ${line.trim().slice(0,180)}` : null).filter(Boolean).slice(0,180).join('\n'));
  for (const [name, start, end] of [['HOME', 'function HomePage(', 'function Empty('], ['TRAIN', 'function TrainPage(', 'function NutritionPage('], ['PROGRESS', 'function ProgressPage(', 'const workoutSessionVolume'], ['HISTORY', 'function WorkoutHistoryPage(', 'function EquipmentPage(']]) {
    const a = source.indexOf(start), b = source.indexOf(end, a + 1);
    if (a >= 0 && b > a) console.log('JARVIS_SECTION_'+name, source.slice(a, b));
  }
  const apiFile = await readFile('server/app.js', 'utf8');
  for (const marker of ['const setSchema', 'const exerciseSchema', 'const workoutSchema', "app.post('/api/workouts", "app.get('/api/workouts"]) {
    const at = apiFile.indexOf(marker);
    if (at >= 0) console.log('JARVIS_API_'+marker, apiFile.slice(Math.max(0, at - 450), Math.min(apiFile.length, at + 5000)));
  }
  for (const term of ['Today\'s plan', 'today’s plan', 'Add exercise', 'Add Exercise', 'Log workout', 'Add exercise to workout', 'calories burned', 'Calories burned', 'Treadmill', 'Elliptical', 'makeSet', 'type="number"']) {
    const at = source.toLowerCase().indexOf(term.toLowerCase());
    if (at >= 0) console.log('JARVIS_SOURCE_TERM', term, source.slice(Math.max(0, at - 850), Math.min(source.length, at + 2300)));
  }
}

execFileSync(process.execPath, ['--check', 'server/app.js']);
console.log('Validated generated JARVIS API syntax.');
console.log('Prepared multi-user invitation registration and per-user reminder delivery.');

console.log('Prepared ' + files.length + ' application source files.');
