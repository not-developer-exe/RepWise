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

// TEMP_HISTORY_CONTEXT: locate the complete history component, navigation and clickable summary cards.
const historySource = await readFile('src/App.jsx', 'utf8');
const historyStart = historySource.indexOf('function ProgressPage(');
if (historyStart >= 0) console.log('TEMP_HISTORY_COMPONENT\\n' + historySource.slice(historyStart, historyStart + 12500));
for (const needle of ['const NAV_ITEMS', 'NAV_ITEMS =', 'const NAV =', 'NAV = [', 'const navigation', 'TRAINING VOLUME', 'Training volume', 'training-volume', 'recent-panel', 'recent-volume', 'View history', "tab === 'progress'", "tab==='progress'", 'function Dashboard', 'function Overview']) {
  let at = -1;
  let hits = 0;
  while ((at = historySource.indexOf(needle, at + 1)) >= 0 && hits < 2) {
    const from = Math.max(0, at - 900);
    const to = Math.min(historySource.length, at + 1800);
    console.log('TEMP_HISTORY_MATCH ' + needle + ' [' + hits + ']\\n' + historySource.slice(from, to));
    hits++;
  }
}
execFileSync(process.execPath, ['--check', 'server/app.js']);
console.log('Validated generated JARVIS API syntax.');
console.log('Prepared multi-user invitation registration and per-user reminder delivery.');

console.log('Prepared ' + files.length + ' application source files.');
