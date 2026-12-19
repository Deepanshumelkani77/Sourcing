import React from 'react'
import i18n from 'i18next'
import { COUNTRIES } from '../components/auth/authShared'

// Text for the supplier portal. The English text is written in the components and its
// Chinese translation is looked up under "supplierPortal" in src/locales/zh.json:
//   text     → exact portal text, e.g. "Save changes" or "{{n}} images"
//   messages → messages that contain values, e.g. "Your {{plan}} includes ..."
// Anything without a translation is shown in English.
//
//   tx('Save changes')                       → a label
//   tx('{{n}} images', { n: 3 })             → a label with values
//   <Rich text="Remove <b>{{name}}</b>?" />  → a sentence with <b> or <i> parts
//   msg(error)                               → a notification, validation or backend message
//
// These are plain functions, so the page that uses them must call useTranslation() once
// to be drawn again when the language changes (SupplierPortal and SupplierResetPassword do).

export const isZh = () => i18n.resolvedLanguage === 'zh'

const zh = (path) => i18n.getResource('zh', 'translation', path) || {}

const lookup = (text) => {
  const found = zh('supplierPortal').text?.[text] ?? zh('supplierPage').serverText?.[text]
  return typeof found === 'string' ? found : undefined
}

const fill = (text, vars) => (vars ? text.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? String(vars[k] ?? '') : m)) : text)

export const tx = (text, vars) => {
  if (typeof text !== 'string') return text
  return fill((isZh() && lookup(text)) || text, vars)
}

// English plural ending: tx('{{n}} day{{s}} left', { n, s: plural(n) })
export const plural = (n) => (n === 1 ? '' : 's')

export const list = (items = []) => items.map((x) => msg(x)).join(isZh() ? '、' : ', ')

export const dateText = (d) =>
  new Date(d).toLocaleDateString(
    isZh() ? 'zh-CN' : 'en-GB',
    isZh() ? { year: 'numeric', month: 'long', day: 'numeric' } : { day: '2-digit', month: 'short', year: 'numeric' }
  )

/* ---------- messages with values ---------- */
let patterns = null
const getPatterns = () => {
  patterns ??= Object.entries(zh('supplierPortal').messages || {}).map(([en, text]) => ({
    text,
    keys: [...en.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]),
    regex: new RegExp(`^${en.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\{\w+\}\}/g, '(.*?)')}$`)
  }))
  return patterns
}

// A value inside a message: a plan or field name, a date such as "19 Dec 2026", or a list of names
const valueText = (v) => {
  if (/^\d{2} [A-Z][a-z]{2,3} \d{4}$/.test(v)) return dateText(v)
  const months = v.match(/^(\d+) months$/)
  if (months) return tx('{{n}} months', { n: months[1] })
  return lookup(v) || (v.includes(', ') ? v.split(', ').map((x) => lookup(x) || x).join('、') : v)
}

const translateSentence = (text) => {
  const exact = lookup(text)
  if (exact) return exact
  for (const p of getPatterns()) {
    const m = text.match(p.regex)
    // ". A" inside a value means the match ran on into the next sentence
    if (m && !m.slice(1).some((v) => /\. [A-Z]/.test(v))) return fill(p.text, Object.fromEntries(p.keys.map((k, i) => [k, valueText(m[i + 1])])))
  }
  return undefined
}

export const msg = (text) => {
  if (typeof text !== 'string' || !text || !isZh()) return text
  const whole = translateSentence(text)
  if (whole) return whole
  // Several sentences in one message
  const parts = text
    .replace(/\. (?=[A-Z])/g, '.\n')
    .split('\n')
    .map(translateSentence)
  return parts.every(Boolean) ? parts.join('') : text
}

/* ---------- sentences with bold or italic parts ---------- */
export const Rich = ({ text, vars, className }) =>
  tx(text)
    .split(/(<b>.*?<\/b>|<i>.*?<\/i>)/)
    .map((part, i) => {
      const [, Tag, inner] = part.match(/^<(b|i)>(.*)<\/\1>$/) || []
      return Tag ? <Tag key={i} className={className}>{fill(inner, vars)}</Tag> : fill(part, vars)
    })

/* ---------- places ---------- */
let regionNames = null
export const countryText = (name) => {
  const iso = isZh() && COUNTRIES.find((c) => c.name === name)?.iso
  if (!iso) return name
  try {
    regionNames ??= new Intl.DisplayNames(['zh-CN'], { type: 'region' })
    return regionNames.of(iso.toUpperCase()) || name
  } catch {
    return name
  }
}

// "Ningbo, China"
export const placeText = ({ city, country }) => [tx(city), countryText(country)].filter(Boolean).join(isZh() ? '，' : ', ')
