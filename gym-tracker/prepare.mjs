import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createBrotliDecompress } from 'node:zlib';
import { pipeline } from 'node:stream/promises';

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

// Make Android web-push delivery urgent and give users a real OS-level test
// notification when they enable background alerts on a device.
const serverPath = 'server/app.js';
let serverSource = await readFile(serverPath, 'utf8');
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
console.log('Prepared ' + files.length + ' application source files.');
