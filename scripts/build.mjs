// Builds the profile header (assets/header-dark.svg, assets/header-light.svg) and the "Latest
// releases" list in README.md from live GitHub and npm data. Runs daily from
// .github/workflows/update.yml; run it locally with `node scripts/build.mjs`.

import { readFileSync, writeFileSync } from 'node:fs'

const USER = 'jhtjernsmo'
const PROJECTS = [
  { repo: 'fjord', name: 'Fjord', what: 'local-first project manager' },
  { repo: 'argos', name: 'Argos', what: 'context engine for AI agents', npm: 'argos-map' },
  { repo: 'crane', name: 'Crane', what: 'API client that keeps secrets' },
  { repo: 'norfaktura', name: 'norfaktura', what: 'Norwegian invoicing in TS' },
]
const THEMES = {
  dark: { bg: '#15171a', line: '#2a2d32', text: '#b4b7bc', strong: '#eceae4', muted: '#7d8188', accent: '#e0a96d' },
  light: { bg: '#f6f5f1', line: '#e2e0d9', text: '#44464b', strong: '#17181a', muted: '#75777c', accent: '#9a5418' },
}
const SANS = "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace"

const headers = { 'User-Agent': 'profile-readme-build', Accept: 'application/vnd.github+json' }
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`

async function json(url, extra = {}) {
  const res = await fetch(url, { headers: { ...headers, ...extra } })
  if (!res.ok) return null
  return res.json()
}

async function latest(p) {
  if (p.npm) {
    const doc = await json(`https://registry.npmjs.org/${p.npm}`, { Authorization: '' })
    const version = doc?.['dist-tags']?.latest
    if (version && !version.includes('stage')) return { version: `npm ${version}`, url: `https://www.npmjs.com/package/${p.npm}`, date: doc.time?.[version] }
  }
  const rel = await json(`https://api.github.com/repos/${USER}/${p.repo}/releases/latest`)
  if (rel?.tag_name) return { version: rel.tag_name, url: rel.html_url, date: rel.published_at }
  return null
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function header(theme, rows) {
  const t = THEMES[theme]
  const W = 840
  const H = 250
  const listX = 400
  const list = rows.map((r, i) => {
    const y = 92 + i * 34
    return `<text x="${listX}" y="${y}" font-family="${MONO}" font-size="14"><tspan fill="${t.accent}">${esc(r.name.toLowerCase())}</tspan></text>
  <text x="${listX + 112}" y="${y}" font-family="${SANS}" font-size="14" fill="${t.text}">${esc(r.what)}</text>
  ${r.version ? `<text x="${W - 32}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="12.5" fill="${t.muted}">${esc(r.version.replace(/^npm /, 'v'))}</text>` : ''}`
  }).join('\n  ')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Jonas Hollund Tjernsmo, developer in Oslo. Open-source projects: ${rows.map((r) => r.name).join(', ')}.">
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${t.bg}" stroke="${t.line}"/>
  <text x="32" y="52" font-family="${MONO}" font-size="12.5" fill="${t.muted}" letter-spacing="0.6">TJERNSMO.NO</text>
  <text x="32" y="98" font-family="${SANS}" font-size="31" font-weight="600" fill="${t.strong}">Jonas Hollund</text>
  <text x="32" y="136" font-family="${SANS}" font-size="31" font-weight="600" fill="${t.strong}">Tjernsmo</text>
  <text x="32" y="172" font-family="${SANS}" font-size="15.5" fill="${t.text}">Developer in Oslo. I build my own</text>
  <text x="32" y="194" font-family="${SANS}" font-size="15.5" fill="${t.text}">products end to end, and ship them.</text>
  <rect x="32" y="214" width="28" height="2" fill="${t.accent}"/>
  <line x1="${listX - 32}" y1="32" x2="${listX - 32}" y2="${H - 32}" stroke="${t.line}"/>
  <text x="${listX}" y="52" font-family="${MONO}" font-size="12.5" fill="${t.muted}" letter-spacing="0.6">OPEN SOURCE</text>
  ${list}
</svg>
`
}

function ago(iso) {
  if (!iso) return ''
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86400000)
  if (days < 1) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 45) return `${days} days ago`
  return new Date(iso).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

const rows = []
for (const p of PROJECTS) rows.push({ ...p, ...(await latest(p)) })

for (const theme of Object.keys(THEMES)) writeFileSync(`assets/header-${theme}.svg`, header(theme, rows))

const releases = rows
  .filter((r) => r.version)
  .sort((a, b) => Date.parse(b.date ?? 0) - Date.parse(a.date ?? 0))
  .map((r) => `- **${r.name}** [${r.version}](${r.url})${r.date ? ` · ${ago(r.date)}` : ''}`)
  .join('\n')
const readme = readFileSync('README.md', 'utf8')
const next = readme.replace(/(<!-- releases:start -->)[\s\S]*?(<!-- releases:end -->)/, `$1\n${releases}\n$2`)
writeFileSync('README.md', next)
console.log(releases)
