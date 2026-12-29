// Standard GitHub / Node builds retain Vite's static output. The hosted Worker
// additionally serves the same files and exposes a room relay over HTTPS.
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { extname } from 'node:path'
if (existsSync('.openai/hosting.json') && JSON.parse(readFileSync('.openai/hosting.json', 'utf8')).d1) {
  const assets = {}
  const types = {
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.html': 'text/html; charset=utf-8',
    '.woff2': 'font/woff2',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.txt': 'text/plain',
  }
  for (const name of readdirSync('dist', { recursive: true })) {
    const type = types[extname(name)]
    if (type) assets['/' + name] = [type, readFileSync('dist/' + name).toString('base64')]
  }
  const worker = readFileSync('edge/worker.mjs', 'utf8') + '\nconst assets=' + JSON.stringify(assets)
  rmSync('dist', { recursive: true })
  mkdirSync('dist/server', { recursive: true })
  writeFileSync('dist/server/index.js', worker)
}
