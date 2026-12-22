import { useEffect, useMemo, useRef, useState } from 'react'
import { ALL_PORTS, PORT_GROUPS, POPULAR_PORTS, portZh } from '../../utils/portsOfLoading'

const MAX = 30
const norm = (s) => String(s || '').trim().toLowerCase()

// Multi-select for ports of loading: searchable list of ports grouped by region, plus any port typed by hand.
const PortSelect = ({ value = [], onChange, placeholder }) => {
  const zh = false
  const t = (s, vars = {}) => String(s).replace(/{{(\w+)}}/g, (_, k) => vars[k] ?? '')
  const show = (name) => (zh && portZh(name)) || name
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const boxRef = useRef(null)
  const listRef = useRef(null)
  const chosen = useMemo(() => new Set(value.map(norm)), [value])

  useEffect(() => {
    if (!open) return
    const close = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const q = norm(query)
  const groups = useMemo(() => {
    const match = (p) => !chosen.has(norm(p.name)) && (!q || norm(p.name).includes(q) || p.zh.includes(query.trim()) || norm(p.group).includes(q))
    const out = []
    if (!q) {
      const popular = POPULAR_PORTS.map((n) => ALL_PORTS.find((p) => p.name === n)).filter(match)
      if (popular.length) out.push({ group: 'Popular', ports: popular })
    }
    PORT_GROUPS.forEach((g) => {
      const ports = g.ports.map((p) => ({ ...p, group: g.group })).filter(match)
      if (ports.length) out.push({ group: g.group, ports })
    })
    return out
  }, [q, query, chosen])
  const flat = groups.flatMap((g) => g.ports)
  const exact = ALL_PORTS.some((p) => norm(p.name) === q || p.zh === query.trim())
  const custom = q && !exact && !chosen.has(q) ? query.trim() : ''
  const options = custom ? [...flat, { name: custom, custom: true }] : flat
  const full = value.length >= MAX

  const add = (name) => {
    const typed = String(name || '').trim()
    // A port typed in Chinese is saved under its English name
    const known = ALL_PORTS.find((p) => norm(p.name) === norm(typed) || p.zh === typed)
    const v = known ? known.name : typed
    if (!v || full || chosen.has(norm(v))) return
    onChange([...value, v])
    setQuery('')
    setActive(0)
  }

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, options.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (open && options[active]) add(options[active].name); else if (query.trim()) add(query) }
    else if (e.key === 'Escape') setOpen(false)
    else if (e.key === 'Backspace' && !query && value.length) onChange(value.slice(0, -1))
  }

  let idx = -1
  const quick = POPULAR_PORTS.filter((n) => !chosen.has(norm(n))).slice(0, 8)

  return (
    <div ref={boxRef} className="relative">
      <div
        onClick={() => { boxRef.current?.querySelector('input')?.focus(); setOpen(true) }}
        className="flex min-h-[44px] cursor-text flex-wrap items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 py-1.5 focus-within:border-[#F41703] focus-within:ring-2 focus-within:ring-[#F41703]/15"
      >
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-700">
            {show(v)}
            <button type="button" onClick={(e) => { e.stopPropagation(); onChange(value.filter((x) => x !== v)) }} aria-label={t('Remove {{name}}', { name: show(v) })} className="text-red-400 hover:text-red-700">×</button>
          </span>
        ))}
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0) }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          disabled={full}
          role="combobox"
          aria-expanded={open}
          aria-label={t('Search ports')}
          placeholder={full ? '' : value.length ? t('Add another port…') : placeholder || t('Search or type a port')}
          className="min-w-[160px] flex-1 border-none bg-transparent px-1 py-1 text-sm outline-none placeholder:text-gray-400"
        />
      </div>

      {open && !full && (
        <div ref={listRef} role="listbox" className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white py-1 shadow-xl">
          {groups.map((g) => (
            <div key={g.group}>
              <p className="sticky top-0 bg-gray-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{t(g.group)}</p>
              {g.ports.map((p) => {
                idx += 1
                const i = idx
                return (
                  <button
                    key={`${g.group}-${p.name}`}
                    type="button"
                    role="option"
                    aria-selected={i === active}
                    data-active={i === active}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => add(p.name)}
                    className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${i === active ? 'bg-red-50 text-[#F41703]' : 'text-gray-700'}`}
                  >
                    <span>{zh ? p.zh : p.name}</span>
                    <span className="text-xs text-gray-400">{zh ? p.name : p.zh}</span>
                  </button>
                )
              })}
            </div>
          ))}
          {custom && (
            <button
              type="button"
              data-active={options.length - 1 === active}
              onMouseEnter={() => setActive(options.length - 1)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(custom)}
              className={`w-full border-t border-gray-100 px-3 py-2 text-left text-sm ${options.length - 1 === active ? 'bg-red-50 text-[#F41703]' : 'text-gray-700'}`}
            >
              + {t('Add “{{name}}”', { name: custom })}
            </button>
          )}
          {!options.length && <p className="px-3 py-3 text-sm text-gray-500">{t('Already added')}</p>}
        </div>
      )}

      {!open && !full && quick.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {quick.map((n) => (
            <button key={n} type="button" onClick={() => add(n)} className="rounded-full border border-dashed border-gray-300 px-2.5 py-0.5 text-xs text-gray-500 hover:border-[#F41703] hover:text-[#F41703]">
              + {show(n)}
            </button>
          ))}
        </div>
      )}
      {full && <p className="mt-1 text-xs text-gray-500">{t('Up to {{n}} ports', { n: MAX })}</p>}
    </div>
  )
}

export default PortSelect
