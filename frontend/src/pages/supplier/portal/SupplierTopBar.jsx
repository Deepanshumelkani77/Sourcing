import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ICONS, Icon, cx } from './ui'
import { tx } from '../../../utils/portalText'

const EXTERNAL = ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5']
const CHEVRON = ['M6 9l6 6 6-6']
const HELP = ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6', 'M12 17h.01']

// Language toggle: English / 中文
const LanguageToggle = () => {
  const { i18n } = useTranslation()
  const zh = i18n.language === 'zh'
  return (
    <div className="flex rounded-lg bg-gray-100 p-0.5 text-xs font-semibold" role="group" aria-label={tx('Language')}>
      {[['en', 'EN'], ['zh', '中文']].map(([code, label]) => {
        const on = (code === 'zh') === zh
        return (
          <button
            key={code}
            type="button"
            onClick={() => i18n.changeLanguage(code)}
            aria-pressed={on}
            className={cx('whitespace-nowrap rounded-md px-2 py-1 transition sm:px-2.5', on ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800')}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Top bar of the supplier portal (replaces the website navbar for signed-in suppliers).
 * account: { firstName, lastName, email } | null
 * company: { name, code, logo } | null
 * menu: [{ key, label, icon, onClick }] extra account-menu items
 */
const SupplierTopBar = ({ account, company, menu = [], onSignOut }) => {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const name = account ? `${account.firstName || ''} ${account.lastName || ''}`.trim() || account.email : ''
  const initial = (company?.name || name || '?').charAt(0).toUpperCase()

  return (
    <header className="sticky top-0 z-40 bg-white/90 shadow-[0_1px_0_rgba(15,23,42,0.06),0_8px_24px_-12px_rgba(15,23,42,0.18)] backdrop-blur-md">
      <div aria-hidden="true" className="h-[3px] bg-gradient-to-r from-[#F41703] via-orange-500 to-amber-400" />
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link to="/supplier/portal" className="flex min-w-0 items-center gap-3" aria-label={tx('Supplier portal home')}>
          <img src="/assets/final_logo.png" alt="IndoChinaBridge" className="h-8 w-auto flex-shrink-0 sm:h-9" />
          <span className="hidden h-7 w-px bg-gray-200 sm:block" />
          <span className="hidden items-center gap-2 rounded-full bg-gray-900 py-1 pl-1 pr-3 text-xs font-semibold text-white shadow-sm sm:inline-flex">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#F41703] to-orange-500">
              <Icon d={ICONS.building} className="h-3 w-3" strokeWidth={2.4} />
            </span>
            {tx('Supplier Centre')}
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <a
            href="/contact"
            target="_blank"
            rel="noopener noreferrer"
            title={tx('Help')}
            aria-label={tx('Help')}
            className="hidden h-9 w-9 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 md:inline-flex"
          >
            <Icon d={HELP} className="h-[18px] w-[18px]" />
          </a>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            title={tx('View website')}
            aria-label={tx('View website')}
            className="hidden h-9 w-9 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 md:inline-flex"
          >
            <Icon d={EXTERNAL} className="h-[18px] w-[18px]" />
          </a>
          <span className="hidden h-6 w-px bg-gray-200 md:block" />
          <LanguageToggle />

          {account && (
            <div className="relative" ref={ref}>
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={open}
                className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2.5 transition hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F41703]"
              >
                <span className="relative rounded-full bg-gradient-to-br from-[#F41703] via-orange-500 to-amber-400 p-[2px]">
                  <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-white text-sm font-bold text-[#F41703]">
                    {company?.logo ? <img src={company.logo} alt="" className="h-full w-full object-contain p-0.5" /> : initial}
                  </span>
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" title={tx('Signed in')} />
                </span>
                <span className="hidden max-w-[160px] text-left sm:block">
                  <span className="block truncate text-sm font-semibold leading-tight text-gray-900">{name}</span>
                  {company?.code && <span className="block truncate font-mono text-[11px] leading-tight text-gray-500">{company.code}</span>}
                </span>
                <Icon d={CHEVRON} className={cx('h-4 w-4 text-gray-400 transition', open && 'rotate-180')} />
              </button>

              {open && (
                <div role="menu" className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl shadow-gray-900/10">
                  <div className="border-b border-gray-100 bg-gradient-to-br from-gray-50 to-white px-4 py-3.5">
                    <p className="truncate text-sm font-semibold text-gray-900">{name}</p>
                    <p className="truncate text-xs text-gray-500">{account.email}</p>
                    {company?.name && <p className="mt-1 truncate text-xs text-gray-600">{company.name}</p>}
                  </div>
                  <div className="py-1">
                    {menu.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        role="menuitem"
                        onClick={() => { setOpen(false); item.onClick() }}
                        className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                      >
                        <Icon d={ICONS[item.icon]} className="h-4 w-4 text-gray-400" />
                        {tx(item.label)}
                      </button>
                    ))}
                    <a href="/" target="_blank" rel="noopener noreferrer" role="menuitem" className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 md:hidden">
                      <Icon d={EXTERNAL} className="h-4 w-4 text-gray-400" />
                      {tx('View website')}
                    </a>
                  </div>
                  <div className="border-t border-gray-100 py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setOpen(false); onSignOut() }}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                    >
                      <Icon d={ICONS.logout} className="h-4 w-4" />
                      {tx('Sign out')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export const SupplierFooter = () => (
  <footer className="border-t border-gray-200 bg-white">
    <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-gray-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
      <p>© {new Date().getFullYear()} IndoChinaBridge · {tx('Supplier Centre')}</p>
      <div className="flex gap-4">
        <a href="/contact" target="_blank" rel="noopener noreferrer" className="hover:text-gray-800">{tx('Contact support')}</a>
        <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="hover:text-gray-800">{tx('Privacy policy')}</a>
        <a href="/supplier" target="_blank" rel="noopener noreferrer" className="hover:text-gray-800">{tx('Supplier plans')}</a>
      </div>
    </div>
  </footer>
)

export default SupplierTopBar
