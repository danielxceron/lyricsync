import puppeteer from 'puppeteer-core'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const WAV = path.join(root, 'e2e-test-audio.wav')
const URL = process.env.E2E_URL || 'http://localhost:5199/'
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'

const results = []
function check(name, ok, info = '') {
  results.push({ name, ok })
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (info ? ' | ' + info : ''))
}

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio']
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message))

  await page.goto(URL, { waitUntil: 'networkidle0' })

  // Descartar onboarding (si aparece)
  const hasOnboard = await page.evaluate(() => !!document.getElementById('onboard'))
  if (hasOnboard) {
    await page.click('#onboardStart').catch(() => {})
    await new Promise(r => setTimeout(r, 100))
  }

  // Cargar audio por el input real
  await (await page.$('#audioFile')).uploadFile(WAV)
  await page.evaluate(() => {
    document.getElementById('audioFile').dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.waitForFunction(() => {
    const a = document.getElementById('audioEl')
    return a && isFinite(a.duration) && a.duration > 0
  }, { timeout: 10000 })
  const duration = await page.$eval('#audioEl', a => a.duration)
  check('audio cargado', duration > 2, 'dur=' + duration.toFixed(2) + 's')

  // Reproducir
  await page.click('#playBtn')
  await page.waitForFunction(() => {
    const a = document.getElementById('audioEl')
    return !a.paused && a.currentTime > 0.05
  }, { timeout: 6000 })
  check('play inicia y avanza', true)

  // 1) Flecha derecha: +1000ms
  const before = await page.$eval('#audioEl', a => a.currentTime * 1000)
  await page.keyboard.press('ArrowRight')
  await new Promise(r => setTimeout(r, 300))
  const after = await page.$eval('#audioEl', a => a.currentTime * 1000)
  check('flecha derecha +1s', after - before > 200, `before=${before.toFixed(0)} after=${after.toFixed(0)}`)

  // 2) Click barra de progreso al 50%
  const bbox = await page.$eval('#progressBar', el => {
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  })
  await page.mouse.click(bbox.x, bbox.y)
  await new Promise(r => setTimeout(r, 300))
  const t50 = await page.$eval('#audioEl', a => a.currentTime * 1000)
  check('click barra 50%', Math.abs(t50 - duration * 500) < 1200, `expected=${(duration * 500).toFixed(0)} got=${t50.toFixed(0)}`)

  // 3) Click waveform al 25%
  const wbox = await page.$eval('#wfCanvas', el => {
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width * 0.25, y: r.top + r.height / 2, w: r.width }
  })
  await page.mouse.click(wbox.x, wbox.y)
  await new Promise(r => setTimeout(r, 300))
  const t25 = await page.$eval('#audioEl', a => a.currentTime * 1000)
  check('click waveform 25%', Math.abs(t25 - duration * 250) < 1200, `expected=${(duration * 250).toFixed(0)} got=${t25.toFixed(0)}`)

  // Sigue reproduciendo y el reloj coincide con el elemento
  const still = await page.evaluate(() => {
    const a = document.getElementById('audioEl')
    return { paused: a.paused, ui: document.getElementById('globalTime').textContent, ct: a.currentTime * 1000 }
  })
  const [hm, mi, ss] = still.ui.split(':').map(Number)
  const uiMs = (ss + mi * 60 + hm * 3600) * 1000
  check('sigue reproduciendo', !still.paused, 'ui=' + still.ui)
  check('UI sin desfase', Math.abs(still.ct - uiMs) < 400, `el=${still.ct.toFixed(0)} ui=${uiMs.toFixed(0)}`)

  await browser.close()

  const pageErrors = errors.filter(e => !e.includes('Failed to load resource'))
  if (pageErrors.length) {
    console.log('\n--- errores de página ---')
    pageErrors.slice(0, 10).forEach(e => console.log(e))
  }
  const failed = results.filter(r => !r.ok)
  console.log('\nE2E: ' + (results.length - failed.length) + '/' + results.length + ' OK')
  process.exit(failed.length ? 1 : 0)
}

main().catch(e => { console.error('E2E CRASH:', e); process.exit(1) })