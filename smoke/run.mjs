import { JSDOM } from 'jsdom'
import { createServer } from 'vite'

// ── JSDOM environment ────────────────────────────────────────────────────────
const dom = new JSDOM(
  '<!DOCTYPE html><html><body><div id="root"></div></body></html>',
  { url: 'http://localhost/', pretendToBeVisual: true }
)
const { window } = dom

globalThis.window = window
globalThis.document = window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true })
globalThis.localStorage = window.localStorage
globalThis.CustomEvent = window.CustomEvent
globalThis.Event = window.Event
globalThis.Node = window.Node
globalThis.Element = window.Element
globalThis.HTMLElement = window.HTMLElement
globalThis.getComputedStyle = window.getComputedStyle
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
globalThis.matchMedia = window.matchMedia = () => ({
  matches: false,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
})
window.scrollTo = () => {}

// seed a business profile so pages that read storage have something
window.localStorage.setItem('phoenix_profile', JSON.stringify({
  companyName: 'Test Restro',
  restaurantType: 'Cafe',
  phone: '03001234567',
  address: '12 Test St',
  currency: 'PKR',
  ownerName: 'Admin',
  staffPin: '1234',
}))

// ── Error capture (global) ──────────────────────────────────────────────────
const globalErrors = []
window.addEventListener('error', (e) => globalErrors.push('window error: ' + (e.error?.message || e.message)))
window.addEventListener('unhandledrejection', (e) => globalErrors.push('unhandledrejection: ' + String(e.reason)))

const results = []
const report = (r) => {
  results.push(r)
  const tag = r.ok ? 'PASS' : 'FAIL'
  console.log(`[${tag}] ${r.name}  (html=${r.htmlLength})`)
  if (!r.ok) console.log('       → ' + r.error)
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

try {
  const { runAll } = await server.ssrLoadModule('/smoke/harness.tsx')
  await runAll(report)

  console.log('')
  console.log('──────────── WORKFLOW TESTS ────────────')
  const { runWorkflow } = await server.ssrLoadModule('/smoke/workflow.tsx')
  await runWorkflow(report)
} catch (e) {
  console.log('[FAIL] harness load/run: ' + String(e?.message || e))
} finally {
  await server.close()
}

console.log('')
console.log('================ SMOKE TEST SUMMARY ================')
const passed = results.filter((r) => r.ok).length
console.log(`Passed: ${passed} / ${results.length}`)
if (globalErrors.length) {
  console.log('Global window errors:')
  globalErrors.forEach((e) => console.log('  ' + e))
}
const failed = results.filter((r) => !r.ok)
if (failed.length) {
  console.log('Failed:')
  failed.forEach((r) => console.log(`  ✗ ${r.name}: ${r.error}`))
  process.exit(1)
} else {
  console.log('ALL PAGES RENDERED WITHOUT WHITE SCREEN OR RUNTIME ERRORS ✓')
}
