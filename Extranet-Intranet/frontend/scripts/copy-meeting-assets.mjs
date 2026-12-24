// Copies the MediaPipe vision runtime (used for the meeting virtual background) from node_modules into
// public/meeting, so it is served from our own origin (the CSP allows no outside scripts). Runs before
// `npm run dev` and `npm run build`; the copied files are not committed (see .gitignore).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const from = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const to = path.join(root, 'public', 'meeting')
fs.mkdirSync(to, { recursive: true })
for (const name of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  fs.copyFileSync(path.join(from, name), path.join(to, name))
}
