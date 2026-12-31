import { analyticsReferrer } from './analytics-referrer.mjs'
import { blockPendingMeasurements } from './audience-withdrawal.mjs'

// The site measurement choice is local. The 30-minute arrival choice never authorizes GA4.
export const settingsKey = 'cowork:audience:v1'
export const lifetime = 180 * 24 * 60 * 60 * 1000
const id = 'G-WH1C8CM79E'
const host = 'https://cowork.bruniaux.com'
const portfolio = 'https://www.florian.bruniaux.com'
const cc = 'https://cc.bruniaux.com'
const disableKey = 'ga-disable-' + id

export function validChoice(value, now = Date.now()) {
  try {
    const saved = JSON.parse(value)
    if (Number.isSafeInteger(saved?.at) && saved.at <= now && now - saved.at < lifetime
      && ['accepted', 'declined'].includes(saved.choice)) return saved
  } catch { /* Missing or malformed choice. */ }
}

// Only count links installed by the guide. Never send the destination, URL tags or fragments.
export function placementFor(path, link) {
  if (!link || link.hasAttribute('download') || link.hasAttribute('ping')) return
  let url
  try { url = new URL(link.href) } catch { return }
  if (url.protocol !== 'https:' || url.username || url.password) return
  if (url.origin === cc && url.pathname === '/') return 'cw_to_cc'
  if (url.origin === portfolio &&
      /^\/(?:(?:fr\/)?(?:about|blog|projects|newsletter)\/|services\/training\/|fr\/offres\/formation\/)?$/.test(url.pathname))
    return 'cw_to_portfolio'
  const prefix = path.startsWith('/fr/') ? '/fr/' : '/'
  if (url.origin !== host || url.pathname !== prefix + 'whitepapers/' || url.search) return
  const page = path.slice(prefix.length)
  if (page === '' && !url.hash && link.closest('.hero-quick-nav')) return 'cw_home_catalogue'
  if (!link.matches('.whitepaper-link')) return
  if (page === 'glossary/' && url.hash === '#wp-00') return 'cw_glossary_setup'
  if (url.hash !== '#wp-01') return
  if (page === '' && link.closest('#prompts')) return 'cw_home_prompts'
  if (page === 'prompts/') return 'cw_prompts'
  if (page === 'workflows/') return 'cw_workflows'
  if (page === 'glossary/') return 'cw_glossary_prompts'
}

let trackEbook
export function trackAcceptedWhitepaper(slug) {
  trackEbook?.(slug)
}

export function initAudienceMeasurement() {
  const root = document.querySelector('[data-cowork-audience]')
  if (!root || root.dataset.ready || location.origin !== host) return
  const canonical = document.querySelector('link[rel=canonical]')?.href
  if (canonical !== host + location.pathname) return
  root.dataset.ready = 'true'
  root.hidden = false
  const settings = root.querySelector('[data-audience-settings]')
  const panel = root.querySelector('[data-audience-options]')
  const guides = new Set((root.dataset.guides ?? '').split(' ').filter(Boolean))
  const description = root.querySelector('[data-source-note]')
  if (description?.dataset?.sourceNote) description.append(' ' + description.dataset.sourceNote)
  let storageFailed = false
  let restoreTransport
  let active = false
  let initialized = false
  let timer
  function read() {
    try { return validChoice(localStorage.getItem(settingsKey)) }
    catch { return undefined }
  }
  function show(open) {
    panel.hidden = !open
    settings.setAttribute('aria-expanded', String(open))
  }
  function gtag() {
    window.dataLayer.push(arguments)
  }
  function track(name, params) {
    if (!active || document.prerendering || read()?.choice !== 'accepted') return
    try { gtag('event', name, params) }
    catch { /* Measurement must not interrupt a link or a successful request. */ }
  }
  trackEbook = slug => {
    if (guides.has(slug)) track('ebook_subscribe', { guide: slug, format: 'pdf' })
  }
  function sync() {
    const saved = storageFailed ? undefined : read()
    clearTimeout(timer)
    // Keep inside the browser's signed 32-bit timer range.
    if (saved) timer = setTimeout(sync, Math.min(2147483647, saved.at + lifetime - Date.now()))
    show(!saved && !document.prerendering)
    const previous = active
    active = saved?.choice === 'accepted' && !document.prerendering
    window[disableKey] = !active
    if (previous && !active) restoreTransport = blockPendingMeasurements(window, id)
    if (active && !previous) {
      restoreTransport?.()
      restoreTransport = undefined
    }
    if (!active) {
      if (previous) {
        for (const name of ['cw_ga', 'cw_ga_' + id.slice(2)]) {
          document.cookie = name + '=; Path=/; Max-Age=0; Secure; SameSite=Lax'
        }
      }
      return
    }
    const referrer = analyticsReferrer(document.referrer, host)
    if (!initialized) {
      initialized = true
      window.dataLayer = window.dataLayer || []
      gtag('consent', 'default', {
        analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      })
      gtag('consent', 'update', { analytics_storage: 'granted' })
      gtag('js', new Date())
      gtag('config', id, {
        send_page_view: false, page_location: canonical, page_referrer: referrer,
        allow_google_signals: false, allow_ad_personalization_signals: false,
        cookie_domain: 'none', cookie_prefix: 'cw', cookie_update: false,
        cookie_expires: Math.floor((saved.at + lifetime - Date.now()) / 1000),
      })
      const script = document.createElement('script')
      script.async = true
      script.referrerPolicy = 'no-referrer'
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id
      document.head.append(script)
    }
    if (!previous) track('page_view', { page_location: canonical, page_referrer: referrer })
  }
  function click(event) {
    if (!active || !event.isTrusted || event.defaultPrevented || event.altKey
        || event.button !== (event.type === 'auxclick' ? 1 : 0)) return
    const placement = placementFor(location.pathname, event.target?.closest?.('a[href]'))
    if (placement) track('resource_link_click', { placement })
  }
  document.addEventListener('click', click)
  document.addEventListener('auxclick', click)
  settings.addEventListener('click', () => {
    show(panel.hidden)
    if (!panel.hidden) panel.querySelector('button').focus()
  })
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      show(false)
      settings.focus({ preventScroll: true })
    }
  })
  for (const button of panel.querySelectorAll('[data-audience-choice]')) {
    button.addEventListener('click', () => {
      const managing = !!read()
      try {
        localStorage.setItem(settingsKey, JSON.stringify({ choice: button.dataset.audienceChoice, at: Date.now() }))
      } catch {
        // Storage can be blocked even if the previous choice can still be read.
        storageFailed = true
        sync()
        show(false)
        return
      }
      storageFailed = false
      sync()
      if (managing) settings.focus({ preventScroll: true })
    })
  }
  window.addEventListener('storage', event => {
    if (event.key === settingsKey || event.key === null) sync()
  })
  window.addEventListener('pageshow', event => { if (event.persisted) sync() })
  document.addEventListener('prerenderingchange', sync)
  sync()
}
