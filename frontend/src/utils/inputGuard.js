// App-wide rules for number, phone and email fields. Installed once in main.jsx, so every
// form follows them without changes to each page.
//
//  • Number fields (type="number"): only digits; a decimal point unless the field is whole-number
//    only (step="1" or inputMode="numeric"); a minus sign only when min is below 0. No "e", "+".
//    Pasted text is cleaned ("$1,250.00" → 1250.00). The mouse wheel no longer changes the value.
//  • Phone fields (type="tel" / inputMode="tel"): digits, spaces and + - ( ) only.
//  • Digit fields (inputMode="numeric"): digits only.
//  • Email fields (type="email"): only characters valid in an address, one @, no spaces;
//    full-width characters from Chinese keyboards (＠ ． 。) become @ and . ; the domain is lowercased.
//  • A form is not submitted while one of these fields is invalid; the first one is shown.
//  • When a field is left with an invalid value it gets a red outline and a short message.
//
// A field can opt out with data-no-guard.

const EMAIL_RX = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/
const PHONE_CHARS = /[^\d+\-()\s]/g
// Full-width ASCII (Chinese / Japanese keyboards) -> normal characters
const halfWidth = (s) => s.replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[\u3002\uFF61]/g, '.').replace(/\u3000/g, ' ')
const cleanEmail = (s) => {
  const v = halfWidth(s).replace(/[^A-Za-z0-9._%+\-'@]/g, '')
  const at = v.indexOf('@')
  return (at < 0 ? v : v.slice(0, at + 1) + v.slice(at + 1).replace(/@/g, '')).slice(0, 254)
}
// Messages can be translated (the website passes its translator in main.jsx)
let translate = (text, vars = {}) => text.replace(/{{(\w+)}}/g, (_, k) => (vars[k] === undefined ? '' : vars[k]))
export const setInputGuardTranslator = (fn) => { if (typeof fn === 'function') translate = fn }

const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set

const kindOf = (el) => {
  if (!(el instanceof HTMLInputElement) || el.readOnly || el.disabled || el.hasAttribute('data-no-guard')) return null
  const type = el.type
  const mode = (el.getAttribute('inputmode') || '').toLowerCase()
  if (type === 'number') return 'number'
  if (type === 'email' || mode === 'email') return 'email'
  if (type === 'tel' || mode === 'tel') return 'tel'
  if (mode === 'numeric') return 'digits'
  if (mode === 'decimal') return 'decimal'
  return null
}

const allowsDecimal = (el) => {
  const step = el.getAttribute('step')
  if ((el.getAttribute('inputmode') || '').toLowerCase() === 'numeric') return false
  return !step || step === 'any' || !Number.isInteger(Number(step))
}
const allowsNegative = (el) => {
  const min = el.getAttribute('min')
  return min !== null && min !== '' && Number(min) < 0
}

// Cleans text for a field kind (used for typing, IME input, autofill and paste)
const clean = (kind, text, el) => {
  const s = String(text ?? '')
  switch (kind) {
    case 'email': return cleanEmail(s)
    case 'tel': return halfWidth(s).replace(PHONE_CHARS, '').replace(/(?!^)\+/g, '')
    case 'digits': return halfWidth(s).replace(/\D+/g, '')
    case 'decimal':
    case 'number': {
      const neg = kind === 'number' && allowsNegative(el) && /^\s*-/.test(s)
      let out = halfWidth(s).replace(/,(?=\d{3}(\D|$))/g, '').replace(/,/g, '.').replace(/[^\d.]/g, '')
      if (kind === 'number' && !allowsDecimal(el)) out = out.split('.')[0]
      else {
        const i = out.indexOf('.')
        if (i >= 0) out = out.slice(0, i + 1) + out.slice(i + 1).replace(/\./g, '')
      }
      return (neg ? '-' : '') + out
    }
    default: return s
  }
}

const setValue = (el, value) => {
  // Bypass React's value tracker so the change reaches the component's onChange
  valueSetter.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

/* ---------------- message bubble ---------------- */
let bubble = null
let form0Shown = false
let bubbleFor = null
const showBubble = (el, text) => {
  if (!bubble) {
    bubble = document.createElement('div')
    bubble.setAttribute('role', 'alert')
    bubble.style.cssText = 'position:fixed;z-index:2000;max-width:280px;padding:6px 10px;border-radius:8px;background:#B91C1C;color:#fff;font:500 12px/1.4 system-ui,sans-serif;box-shadow:0 6px 16px rgba(0,0,0,.18);pointer-events:none;transition:opacity .15s'
    document.body.appendChild(bubble)
  }
  const r = el.getBoundingClientRect()
  if (!r.width) return hideBubble()
  bubble.textContent = text
  bubble.style.opacity = '1'
  bubble.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 290))}px`
  const below = r.bottom + 6
  bubble.style.top = below + 34 > window.innerHeight ? `${Math.max(8, r.top - 34)}px` : `${below}px`
  bubbleFor = el
}
const hideBubble = () => {
  if (bubble) bubble.style.opacity = '0'
  bubbleFor = null
}

/* ---------------- checks when leaving a field ---------------- */
const problemFor = (kind, el) => {
  const v = el.value.trim()
  if (kind === 'number') {
    if (el.validity.badInput) return translate('Enter a number')
    if (!v) return ''
    const n = Number(v)
    const min = el.getAttribute('min')
    const max = el.getAttribute('max')
    if (min !== null && min !== '' && n < Number(min)) return translate('Enter {{n}} or more', { n: Number(min) })
    if (max !== null && max !== '' && n > Number(max)) return translate('Enter {{n}} or less', { n: Number(max) })
    if (!allowsDecimal(el) && !Number.isInteger(n)) return translate('Enter a whole number')
    return ''
  }
  if (!v) return ''
  if (kind === 'email' && !EMAIL_RX.test(v)) return translate('Enter a valid email address, e.g. name@company.com')
  if (kind === 'tel') {
    const digits = v.replace(/\D/g, '').length
    if (digits < 6 || digits > 15) return translate('Enter a valid phone number (6–15 digits)')
  }
  return ''
}

const mark = (el, problem) => {
  if (problem) {
    el.setAttribute('data-guard-invalid', '')
    el.setAttribute('aria-invalid', 'true')
    el.dataset.guardMessage = problem
  } else if (el.hasAttribute('data-guard-invalid')) {
    el.removeAttribute('data-guard-invalid')
    el.removeAttribute('aria-invalid')
    delete el.dataset.guardMessage
    if (bubbleFor === el) hideBubble()
  }
}

export const installInputGuard = () => {
  if (typeof window === 'undefined' || window.__inputGuard) return
  window.__inputGuard = true

  const style = document.createElement('style')
  style.textContent = `input[data-guard-invalid]{border-color:#DC2626!important;box-shadow:0 0 0 3px rgba(220,38,38,.15)!important}
input[type=number]{-moz-appearance:textfield}
input[type=number]::-webkit-outer-spin-button,input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}`
  document.head.appendChild(style)

  // Number fields: block keys that are never part of a valid number
  document.addEventListener('keydown', (e) => {
    const el = e.target
    if (kindOf(el) !== 'number' || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return
    const k = e.key
    if (/\d/.test(k)) return
    if (k === '.') { if (allowsDecimal(el)) return }
    else if (k === '-' && allowsNegative(el)) return
    e.preventDefault()
  }, true)

  // Text-like fields: clean the value before React reads it (typing, IME, autofill, drop)
  document.addEventListener('input', (e) => {
    const el = e.target
    const kind = kindOf(el)
    if (!kind || kind === 'number' || e.isComposing) return
    const before = el.value
    const after = clean(kind, before, el)
    if (after !== before) {
      let caret = null
      try { caret = el.selectionStart } catch { /* email fields have no selection */ }
      valueSetter.call(el, after)
      if (caret !== null) {
        const pos = Math.max(0, caret - (before.length - after.length))
        try { el.setSelectionRange(pos, pos) } catch { /* ignore */ }
      }
    }
    if (el.hasAttribute('data-guard-invalid')) mark(el, problemFor(kind, el))
  }, true)

  // IME (e.g. Chinese keyboards) finishes text in one go
  document.addEventListener('compositionend', (e) => {
    const el = e.target
    const kind = kindOf(el)
    if (!kind || kind === 'number') return
    const after = clean(kind, el.value, el)
    if (after !== el.value) setValue(el, after)
  }, true)

  // Paste: clean the pasted text instead of rejecting it
  document.addEventListener('paste', (e) => {
    const el = e.target
    const kind = kindOf(el)
    if (!kind) return
    const text = e.clipboardData?.getData('text') ?? ''
    const cleaned = clean(kind, text.trim(), el)
    if (cleaned === text) return
    e.preventDefault()
    if (kind === 'number') {
      if (cleaned && !Number.isNaN(Number(cleaned))) setValue(el, cleaned)
      return
    }
    let start = el.value.length
    let end = start
    try { start = el.selectionStart ?? start; end = el.selectionEnd ?? end } catch { /* email */ }
    setValue(el, clean(kind, el.value.slice(0, start) + cleaned + el.value.slice(end), el))
  }, true)

  // The mouse wheel over a focused number field scrolls the page instead of changing the value
  document.addEventListener('wheel', (e) => {
    const el = e.target
    if (kindOf(el) === 'number' && document.activeElement === el) el.blur()
  }, { capture: true, passive: true })

  // Leaving a field: trim emails, then show a red outline and message when the value is not valid
  document.addEventListener('focusout', (e) => {
    const el = e.target
    const kind = kindOf(el)
    if (!kind) return
    if (kind === 'email') {
      // Lowercase the domain (the part after @); the name part is kept as typed
      const v = el.value.trim()
      const at = v.lastIndexOf('@')
      const tidy = at > 0 ? v.slice(0, at + 1) + v.slice(at + 1).toLowerCase() : v
      if (tidy !== el.value) setValue(el, tidy)
    }
    const problem = problemFor(kind, el)
    mark(el, problem)
    if (problem) showBubble(el, problem)
    else if (bubbleFor === el) hideBubble()
  }, true)

  // The browser's own popup for these fields is replaced by the message above (one message, same style)
  document.addEventListener('invalid', (e) => {
    const el = e.target
    const kind = kindOf(el)
    if (!kind) return
    const problem = problemFor(kind, el)
    if (!problem) return
    e.preventDefault()
    mark(el, problem)
    if (!form0Shown) { form0Shown = true; el.focus(); setTimeout(() => { showBubble(el, problem); form0Shown = false }, 0) }
  }, true)

  // Submitting a form: stop it while a guarded field is invalid and point at the first one
  document.addEventListener('submit', (e) => {
    const form = e.target
    if (!(form instanceof HTMLFormElement)) return
    for (const el of form.querySelectorAll('input')) {
      const kind = kindOf(el)
      if (!kind) continue
      const problem = problemFor(kind, el)
      mark(el, problem)
      if (problem) {
        e.preventDefault()
        e.stopPropagation()
        el.focus()
        el.scrollIntoView({ block: 'center', behavior: 'smooth' })
        setTimeout(() => showBubble(el, problem), 350)
        return
      }
    }
  }, true)

  document.addEventListener('focusin', (e) => {
    const el = e.target
    if (el instanceof HTMLInputElement && el.dataset.guardMessage) showBubble(el, el.dataset.guardMessage)
    else if (bubbleFor && bubbleFor !== el) hideBubble()
  }, true)
  document.addEventListener('mousedown', (e) => { if (bubbleFor && e.target !== bubbleFor) hideBubble() }, true)
  window.addEventListener('scroll', hideBubble, true)
  window.addEventListener('resize', hideBubble)
}
