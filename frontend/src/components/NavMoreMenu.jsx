import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

// Menu button at the end of the desktop navbar, for pages that don't need a place in
// the main row. On mobile these links are in the navbar's own menu.

const LINKS = [
  { to: '/blog', label: 'nav.blog', icon: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM8 8h8M8 12h8M8 16h5' },
  { to: '/career', label: 'nav.career', icon: 'M4 8h16a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1zM8 8V6a2 2 0 012-2h4a2 2 0 012 2v2M3 13h18' },
  { to: '/reviews', label: 'nav.reviews', icon: 'M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.7-5.3 2.7 1-5.8L3.5 9.7l5.9-.9z' }
]

const NavMoreMenu = () => {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const trigger = useRef(null)

  const isActive = (to) => pathname === to || pathname.startsWith(`${to}/`)
  const anyActive = LINKS.some((l) => isActive(l.to))

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (e) => !root.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative flex-shrink-0">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="nav-more-menu"
        aria-label={t('nav.more')}
        className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors duration-200 ${
          open || anyActive ? 'border-[#F41703]/30 bg-red-50 text-[#F41703]' : 'border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-50'
        }`}
      >
        <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d={open ? 'M6 18L18 6M6 6l12 12' : 'M4 6h16M4 12h16M4 18h16'} />
        </svg>
      </button>

      {open && (
        <ul id="nav-more-menu" className="absolute right-0 top-full mt-2 w-48 overflow-hidden rounded-xl bg-white py-1.5 text-left shadow-2xl ring-1 ring-black/5 animate-loc-in">
          {LINKS.map((l) => (
            <li key={l.to}>
              <Link
                to={l.to}
                onClick={() => setOpen(false)}
                aria-current={isActive(l.to) ? 'page' : undefined}
                className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors duration-150 ${
                  isActive(l.to) ? 'bg-red-50 font-medium text-[#F41703]' : 'text-gray-700 hover:bg-gray-50 hover:text-[#F41703]'
                }`}
              >
                <svg className="h-4 w-4 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d={l.icon} /></svg>
                {t(l.label)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default NavMoreMenu
