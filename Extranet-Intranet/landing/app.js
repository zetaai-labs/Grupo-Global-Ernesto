/* Grupo Global landing page: links to the platform, six languages, interactive globe, scroll animations. No libraries. */
(function () {
  'use strict'

  var APP_URL = (window.GG_CONFIG && window.GG_CONFIG.APP_URL) || ''
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  var $ = function (selector, root) { return (root || document).querySelector(selector) }
  var $$ = function (selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)) }

  /* ---------- Links into the platform ---------- */
  // Set by linkPlatform() below, with the chosen language.

  /* ---------- Language (Spanish is written in the page; the others come from i18n.js) ---------- */
  var I18N = window.GG_I18N
  var LANGS = I18N.languages.map(function (l) { return l.code })
  var FLAGS = { eu: 'EU', in: 'IN', ae: 'AE', la: 'LA', us: 'US', ma: 'MA', af: 'AF' }
  var CORRIDORS = I18N.corridors
  var MODULES = I18N.modules

  var ES = {}
  $$('[data-i18n]').forEach(function (el) { ES[el.getAttribute('data-i18n')] = el.innerHTML })

  function pickLanguage() {
    var asked = new URLSearchParams(window.location.search).get('lang')
    if (LANGS.indexOf(asked) >= 0) return asked
    try { var saved = localStorage.getItem('gg_lang'); if (LANGS.indexOf(saved) >= 0) return saved } catch (e) { /* private mode */ }
    var browser = (navigator.languages || [navigator.language || '']).map(function (l) { return String(l).slice(0, 2).toLowerCase() })
    for (var i = 0; i < browser.length; i++) if (LANGS.indexOf(browser[i]) >= 0) return browser[i]
    return 'es'
  }
  var lang = pickLanguage()

  // The platform opens in the same language (it reads ?lang=).
  function linkPlatform() {
    $$('[data-app]').forEach(function (link) {
      var path = link.getAttribute('data-app')
      link.href = APP_URL + path + (path.indexOf('?') >= 0 ? '&' : '?') + 'lang=' + lang
    })
  }

  var langSelect = $('#lang-select')
  langSelect.innerHTML = I18N.languages.map(function (l) {
    return '<option value="' + l.code + '" lang="' + l.code + '">' + l.name + '</option>'
  }).join('')
  langSelect.addEventListener('change', function () { setLang(langSelect.value) })

  function setLang(next) {
    lang = next
    try { localStorage.setItem('gg_lang', next) } catch (e) { /* private mode */ }
    var info = I18N.languages.filter(function (l) { return l.code === next })[0]
    document.documentElement.lang = next
    document.documentElement.dir = info.dir || 'ltr'
    var dict = I18N.text[next] || {}
    $$('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n')
      el.innerHTML = next !== 'es' && dict[key] ? dict[key] : ES[key]
    })
    langSelect.value = next
    $('#lang-code').textContent = info.short
    document.title = I18N.title[next]
    linkPlatform()
    linkContacts()
    showCorridor(currentCorridor, false)
    showRoute(routeIndex)
    renderRing()
  }

  /* ---------- Navigation ---------- */
  var nav = $('.nav')
  var onScroll = function () { nav.classList.toggle('is-solid', window.scrollY > 40) }
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
  var burger = $('.nav-burger')
  burger.addEventListener('click', function () {
    var open = nav.classList.toggle('menu-open')
    burger.setAttribute('aria-expanded', String(open))
  })
  $$('.nav-links a').forEach(function (a) { a.addEventListener('click', function () { nav.classList.remove('menu-open'); burger.setAttribute('aria-expanded', 'false') }) })

  // Highlight the menu entry of the section on screen.
  if ('IntersectionObserver' in window) {
    var linkFor = {}
    $$('.nav-links a').forEach(function (a) { linkFor[a.getAttribute('href').slice(1)] = a })
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var link = linkFor[entry.target.id]
        if (link && entry.isIntersecting) {
          $$('.nav-links a').forEach(function (a) { a.classList.remove('is-current') })
          link.classList.add('is-current')
        }
      })
    }, { rootMargin: '-45% 0px -50% 0px' })
    Object.keys(linkFor).forEach(function (id) { var section = document.getElementById(id); if (section) spy.observe(section) })
  }

  /* ---------- Contact links: also copy, since many computers have no email or phone app to open ---------- */
  var toast = document.createElement('div')
  toast.className = 'toast'
  toast.setAttribute('role', 'status')
  document.body.appendChild(toast)
  var toastTimer = null
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text)
    var area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    try { document.execCommand('copy') } catch (e) { /* the notice still shows the text */ }
    document.body.removeChild(area)
    return Promise.resolve()
  }
  // WhatsApp and email open with a ready message in the page language.
  function linkContacts() {
    var message = encodeURIComponent(I18N.message[lang])
    $$('[data-wa]').forEach(function (link) { link.href = 'https://wa.me/34643925187?text=' + message })
    $$('[data-mail]').forEach(function (link) {
      link.href = 'mailto:' + link.getAttribute('data-mail') + '?subject=' + encodeURIComponent(I18N.mailSubject[lang]) + '&body=' + message
    })
  }
  $$('[data-copy]').forEach(function (link) {
    link.addEventListener('click', function () {
      var text = link.textContent.trim()
      copyText(text).catch(function () { /* the notice still shows the text */ })
      toast.textContent = I18N.copied[lang] + ' ' + text
      toast.classList.add('is-on')
      clearTimeout(toastTimer)
      toastTimer = setTimeout(function () { toast.classList.remove('is-on') }, 3200)
    })
  })

  /* ---------- Sign-in chooser ---------- */
  var modal = $('#signin')
  var lastFocus = null
  function openModal() {
    lastFocus = document.activeElement
    modal.hidden = false
    document.body.style.overflow = 'hidden'
    $('.choose-item', modal).focus()
  }
  function closeModal() {
    modal.hidden = true
    document.body.style.overflow = ''
    if (lastFocus) lastFocus.focus()
  }
  $$('[data-open-signin]').forEach(function (b) { b.addEventListener('click', openModal) })
  $$('[data-close]', modal).forEach(function (b) { b.addEventListener('click', closeModal) })
  document.addEventListener('keydown', function (event) {
    if (modal.hidden) return
    if (event.key === 'Escape') closeModal()
    if (event.key === 'Tab') {
      var items = $$('a, button', modal)
      var first = items[0]
      var last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
  })

  /* ---------- Scroll reveal and counters ---------- */
  function countUp(el) {
    var target = Number(el.getAttribute('data-count'))
    var suffix = el.getAttribute('data-suffix') || ''
    if (reduceMotion) { el.textContent = target + suffix; return }
    var start = null
    var step = function (now) {
      if (!start) start = now
      var p = Math.min((now - start) / 1400, 1)
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))) + suffix
      if (p < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  if ('IntersectionObserver' in window && !reduceMotion) {
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return
        var el = entry.target
        var siblings = $$('.reveal', el.parentElement)
        el.style.transitionDelay = Math.min(siblings.indexOf(el), 5) * 90 + 'ms'
        el.classList.add('is-visible')
        $$('[data-count]', el).forEach(countUp)
        seen.unobserve(el)
      })
    }, { threshold: 0.15 })
    $$('.reveal').forEach(function (el) { seen.observe(el) })
  } else {
    $$('.reveal').forEach(function (el) { el.classList.add('is-visible') })
    $$('[data-count]').forEach(countUp)
  }

  /* ---------- 3D tilt on cards ---------- */
  if (!reduceMotion && window.matchMedia('(hover: hover)').matches) {
    $$('.tilt').forEach(function (card) {
      card.addEventListener('pointermove', function (event) {
        var r = card.getBoundingClientRect()
        var x = (event.clientX - r.left) / r.width - 0.5
        var y = (event.clientY - r.top) / r.height - 0.5
        card.style.transform = 'perspective(900px) rotateX(' + (-y * 6) + 'deg) rotateY(' + (x * 8) + 'deg) translateY(-4px)'
      })
      card.addEventListener('pointerleave', function () { card.style.transform = '' })
    })
  }

  /* ---------- Corridors ---------- */
  var currentCorridor = 'eu'
  function showCorridor(key, animate) {
    currentCorridor = key
    var data = CORRIDORS[key][lang]
    $('#corridor-name').textContent = data[0]
    $('#corridor-desc').textContent = data[1]
    $('#corridor-flag').textContent = FLAGS[key]
    $('#corridor-tags').innerHTML = data[2].map(function (tag) { return '<li>' + tag + '</li>' }).join('')
    $$('.corridor-tab').forEach(function (tab) {
      var on = tab.getAttribute('data-corridor') === key
      tab.classList.toggle('is-active', on)
      tab.setAttribute('aria-selected', String(on))
    })
    if (animate) {
      var text = $('.corridor-text')
      text.classList.remove('swap')
      void text.offsetWidth
      text.classList.add('swap')
    }
  }
  $$('.corridor-tab').forEach(function (tab) {
    tab.addEventListener('click', function () { showCorridor(tab.getAttribute('data-corridor'), true) })
  })

  /* ---------- Hero: the corridor card follows the globe's highlighted route ---------- */
  var ROUTES = ['in', 'ae', 'la', 'us', 'ma', 'af']
  var routeIndex = 0
  function showRoute(index) {
    var key = ROUTES[index]
    var spain = I18N.spain[lang]
    var data = CORRIDORS[key][lang]
    $('#route-from').textContent = spain
    $('#route-to').textContent = data[0].split(' / ')[0]
    $('#route-text').textContent = data[2].join(' · ')
    var bar = $('#route-bar')
    bar.classList.remove('run')
    void bar.offsetWidth
    if (!reduceMotion) bar.classList.add('run')
  }
  if (!reduceMotion) {
    setInterval(function () { routeIndex = (routeIndex + 1) % ROUTES.length; showRoute(routeIndex) }, 4500)
  }

  /* ---------- 3D ring of platform modules ---------- */
  function renderRing() {
    var ring = $('#ring')
    if (!ring) return
    var items = MODULES[lang]
    var radius = window.innerWidth < 720 ? 280 : 430
    ring.innerHTML = items.map(function (name, i) {
      return '<span style="transform: rotateY(' + (i * 360 / items.length) + 'deg) translateZ(' + radius + 'px)">' + name + '</span>'
    }).join('')
  }
  window.addEventListener('resize', renderRing)

  /* ---------- Platform screens stacked in 3D ---------- */
  var screens = $$('.screen')
  var tabs = $$('.showcase-tabs button')
  var front = 0
  function showScreen(index) {
    front = index
    screens.forEach(function (screen) {
      var n = Number(screen.getAttribute('data-screen'))
      screen.setAttribute('data-slot', String((n - index + screens.length) % screens.length))
    })
    tabs.forEach(function (tab) { tab.classList.toggle('is-active', Number(tab.getAttribute('data-show')) === index) })
  }
  tabs.forEach(function (tab) { tab.addEventListener('click', function () { showScreen(Number(tab.getAttribute('data-show'))); clearInterval(cycle) }) })
  screens.forEach(function (screen) { screen.addEventListener('click', function () { showScreen(Number(screen.getAttribute('data-screen'))); clearInterval(cycle) }) })
  showScreen(0)
  var cycle = reduceMotion ? null : setInterval(function () { showScreen((front + 1) % screens.length) }, 3800)
  var stage = $('#showcase')
  if (stage && !reduceMotion && window.matchMedia('(hover: hover)').matches) {
    stage.addEventListener('pointermove', function (event) {
      var r = stage.getBoundingClientRect()
      var x = (event.clientX - r.left) / r.width - 0.5
      var y = (event.clientY - r.top) / r.height - 0.5
      stage.style.transform = 'rotateY(' + (x * 10) + 'deg) rotateX(' + (-y * 8) + 'deg)'
    })
    stage.addEventListener('pointerleave', function () { stage.style.transform = '' })
  }

  /* ---------- Depth: the Nexus banner turns as it scrolls and follows the mouse ---------- */
  var depth = $('[data-depth]')
  if (depth && !reduceMotion && window.innerWidth > 1020) {
    var mouseX = 0, mouseY = 0
    var tiltDepth = function () {
      var r = depth.getBoundingClientRect()
      var progress = Math.max(-1, Math.min(1, (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight))
      depth.style.transform = 'perspective(1200px) rotateY(' + (10 - mouseX * 8) + 'deg) rotateX(' + (4 + progress * 8 + mouseY * 6) + 'deg)'
    }
    window.addEventListener('scroll', tiltDepth, { passive: true })
    depth.addEventListener('pointermove', function (event) {
      var r = depth.getBoundingClientRect()
      mouseX = (event.clientX - r.left) / r.width - 0.5
      mouseY = (event.clientY - r.top) / r.height - 0.5
      tiltDepth()
    })
    depth.addEventListener('pointerleave', function () { mouseX = 0; mouseY = 0; tiltDepth() })
    tiltDepth()
  }

  setLang(lang)
  var year = $('#year')
  if (year) year.textContent = String(new Date().getFullYear())

  /* ---------- Interactive globe ---------- */
  var canvas = $('#globe')
  var ctx = canvas.getContext && canvas.getContext('2d')
  if (!ctx) return

  // Headquarters in Spain, linked to one city per corridor (the order matches ROUTES).
  var HQ = { lat: 40.4, lon: -3.7 }
  var CITIES = [
    { lat: 28.6, lon: 77.2 },   // New Delhi
    { lat: 25.2, lon: 55.3 },   // Dubai
    { lat: 19.4, lon: -99.1 },  // Mexico City
    { lat: 40.7, lon: -74.0 },  // New York
    { lat: 33.6, lon: -7.6 },   // Casablanca
    { lat: -26.2, lon: 28.0 },  // Johannesburg
    { lat: -23.5, lon: -46.6 }, // São Paulo
    { lat: 43.7, lon: -79.4 },  // Toronto
    { lat: 6.5, lon: 3.4 },     // Lagos
    { lat: 19.1, lon: 72.9 },   // Mumbai
  ]
  var ACTIVE_CITY = [0, 1, 2, 3, 4, 5] // city lit up for each ROUTES entry

  var rad = Math.PI / 180
  function toVec(lat, lon) {
    var la = lat * rad, lo = lon * rad
    return [Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)]
  }
  // Points spread evenly over the sphere (Fibonacci lattice).
  var DOTS = []
  var count = window.innerWidth < 720 ? 700 : 1400
  for (var i = 0; i < count; i++) {
    var y = 1 - (i / (count - 1)) * 2
    var r = Math.sqrt(1 - y * y)
    var theta = i * 2.399963229728653
    DOTS.push([Math.cos(theta) * r, y, Math.sin(theta) * r])
  }
  var hq = toVec(HQ.lat, HQ.lon)
  // Each link is a great-circle arc lifted above the surface.
  var ARCS = CITIES.map(function (c) {
    var b = toVec(c.lat, c.lon)
    var dot = hq[0] * b[0] + hq[1] * b[1] + hq[2] * b[2]
    var omega = Math.acos(Math.max(-1, Math.min(1, dot)))
    var pts = []
    for (var s = 0; s <= 48; s++) {
      var t = s / 48
      var k1 = Math.sin((1 - t) * omega) / Math.sin(omega)
      var k2 = Math.sin(t * omega) / Math.sin(omega)
      var lift = 1 + 0.22 * Math.sin(Math.PI * t) * Math.min(1, omega)
      pts.push([(k1 * hq[0] + k2 * b[0]) * lift, (k1 * hq[1] + k2 * b[1]) * lift, (k1 * hq[2] + k2 * b[2]) * lift])
    }
    return { end: b, pts: pts }
  })

  var W = 0, H = 0, DPR = 1, cx = 0, cy = 0, R = 0
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2)
    W = canvas.clientWidth
    H = canvas.clientHeight
    canvas.width = W * DPR
    canvas.height = H * DPR
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
    // Sized to the visible screen, not to the hero's full height.
    var VH = Math.min(H, window.innerHeight)
    var wide = W > 1020
    R = Math.min(wide ? W * 0.25 : W * 0.48, VH * (wide ? 0.36 : 0.3))
    cx = wide ? W * 0.74 : W * 0.5
    cy = wide ? VH * 0.5 : VH * 0.27
    canvas.style.opacity = wide ? '1' : '0.45'
  }
  window.addEventListener('resize', resize)
  resize()

  // A point at longitude L faces the viewer when L + spin = 90°: start centred on 25°E (Spain to India).
  var spin = (90 - 25) * rad
  var tilt = 0.38 // seen slightly from the north
  var velocity = reduceMotion ? 0 : 0.0016
  var dragging = false, lastX = 0, lastY = 0

  function project(v) {
    var cs = Math.cos(spin), sn = Math.sin(spin)
    var x = v[0] * cs - v[2] * sn
    var z = v[0] * sn + v[2] * cs
    var ct = Math.cos(tilt), st = Math.sin(tilt)
    var y = v[1] * ct - z * st
    z = v[1] * st + z * ct
    return [cx - x * R, cy - y * R, z] // east on the right
  }

  function frame(time) {
    ctx.clearRect(0, 0, W, H)
    // Atmosphere
    var glow = ctx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.35)
    glow.addColorStop(0, 'rgba(43,179,230,0.18)')
    glow.addColorStop(1, 'rgba(43,179,230,0)')
    ctx.fillStyle = glow
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.35, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = 'rgba(127,216,245,0.25)'
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke()

    // Sphere dots, brighter towards the viewer
    for (var d = 0; d < DOTS.length; d++) {
      var p = project(DOTS[d])
      if (p[2] < 0) continue
      ctx.fillStyle = 'rgba(127,216,245,' + (0.18 + p[2] * 0.7).toFixed(3) + ')'
      ctx.fillRect(p[0], p[1], 1.9, 1.9)
    }

    var active = ACTIVE_CITY[routeIndex]
    // Arcs with a travelling pulse
    ARCS.forEach(function (arc, index) {
      var on = index === active
      ctx.beginPath()
      var drawing = false
      for (var s = 0; s < arc.pts.length; s++) {
        var q = project(arc.pts[s])
        if (q[2] < -0.15) { drawing = false; continue }
        if (!drawing) { ctx.moveTo(q[0], q[1]); drawing = true } else ctx.lineTo(q[0], q[1])
      }
      ctx.strokeStyle = on ? 'rgba(127,216,245,0.95)' : 'rgba(43,179,230,0.35)'
      ctx.lineWidth = on ? 2 : 1
      ctx.stroke()
      var t = ((time / (on ? 1600 : 2600)) + index * 0.17) % 1
      var pulse = project(arc.pts[Math.floor(t * (arc.pts.length - 1))])
      if (pulse[2] > -0.15) {
        ctx.fillStyle = on ? '#ffffff' : 'rgba(127,216,245,0.9)'
        ctx.beginPath(); ctx.arc(pulse[0], pulse[1], on ? 3 : 2, 0, Math.PI * 2); ctx.fill()
      }
      var end = project(arc.end)
      if (end[2] > 0) {
        ctx.fillStyle = on ? '#7fd8f5' : 'rgba(43,179,230,0.8)'
        ctx.beginPath(); ctx.arc(end[0], end[1], on ? 4.5 : 3, 0, Math.PI * 2); ctx.fill()
        if (on) {
          var ring = (time / 900) % 1
          ctx.strokeStyle = 'rgba(127,216,245,' + (1 - ring).toFixed(2) + ')'
          ctx.beginPath(); ctx.arc(end[0], end[1], 4 + ring * 16, 0, Math.PI * 2); ctx.stroke()
        }
      }
    })

    // Headquarters
    var h = project(hq)
    if (h[2] > 0) {
      var beat = (time / 1200) % 1
      ctx.fillStyle = '#ffffff'
      ctx.beginPath(); ctx.arc(h[0], h[1], 5, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,' + (1 - beat).toFixed(2) + ')'
      ctx.beginPath(); ctx.arc(h[0], h[1], 6 + beat * 20, 0, Math.PI * 2); ctx.stroke()
    }

    if (!dragging) spin += velocity
  }

  var running = false
  function loop(time) {
    if (!running) return
    frame(time)
    requestAnimationFrame(loop)
  }
  function start() { if (!running && !reduceMotion) { running = true; requestAnimationFrame(loop) } }
  function stop() { running = false }
  if (reduceMotion) frame(0)
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) { entries[0].isIntersecting ? start() : stop() }).observe(canvas)
  } else start()
  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start() })

  // Drag to turn the globe.
  canvas.addEventListener('pointerdown', function (event) { dragging = true; lastX = event.clientX; lastY = event.clientY; canvas.setPointerCapture(event.pointerId) })
  canvas.addEventListener('pointermove', function (event) {
    if (!dragging) return
    spin += (event.clientX - lastX) * 0.005
    tilt = Math.max(-1.2, Math.min(1.2, tilt + (event.clientY - lastY) * 0.004))
    lastX = event.clientX; lastY = event.clientY
    if (reduceMotion) frame(0)
  })
  var release = function () { dragging = false }
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('pointercancel', release)
})()
