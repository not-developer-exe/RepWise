import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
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
console.log('Prepared ' + files.length + ' application source files.');