// Runs after `npm install` in the backend (postinstall). Only on Render (RENDER=true): it builds the
// frontend so the backend can serve the screens on the same address (see src/frontendStatic.js).
// Everywhere else (local dev, Docker, Plesk, CI) it does nothing.
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const frontend = fileURLToPath(new URL('../../frontend', import.meta.url))

if (process.env.RENDER !== 'true') process.exit(0)
if (!fs.existsSync(`${frontend}/package.json`)) {
  console.log('[render-build] No frontend folder next to the backend. Skipping the screens build.')
  process.exit(0)
}

console.log('[render-build] Building the frontend for single-app hosting...')
const run = (command) => execSync(command, { cwd: frontend, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'development' } })
run('npm ci --include=dev')
run('npm run build')
console.log('[render-build] Frontend built in frontend/dist.')
