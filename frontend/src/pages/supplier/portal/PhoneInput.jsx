import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { COUNTRIES, COUNTRY_BY_ISO, CountryCodeSelect, useFlagIcons } from '../../../components/auth/authShared'
import { countryText } from '../../../utils/portalText'
import { Input } from './ui'

/*
 * Phone number with the same country code picker as the supplier sign-up form.
 * The value is one string, "+86 13812345678", so it stays readable for the team.
 * Older numbers without a code (or saved as "+8613812345678") are read as well.
 */

// Countries that share a dialling code: the one picked when reading a saved number
const PREFERRED = { 1: 'us', 7: 'ru', 44: 'gb', 61: 'au', 262: 're', 590: 'gp', 47: 'no', 358: 'fi', 39: 'it', 212: 'ma' }
const BY_DIAL_LENGTH = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length)

export const parsePhone = (value, fallbackIso = 'cn') => {
  const raw = String(value || '').trim()
  if (!raw.startsWith('+')) return { iso: fallbackIso, number: raw.replace(/\D/g, '') }
  const digits = raw.slice(1).replace(/\D/g, '')
  // With a space after the code, the code is exactly what comes before it
  const spaced = raw.match(/^\+(\d{1,4})\s+(.*)$/)
  const match = spaced
    ? COUNTRIES.find((c) => c.dial === spaced[1])
    : BY_DIAL_LENGTH.find((c) => digits.startsWith(c.dial))
  if (!match) return { iso: fallbackIso, number: digits }
  const iso = PREFERRED[match.dial] && COUNTRY_BY_ISO[PREFERRED[match.dial]] ? PREFERRED[match.dial] : match.iso
  return { iso, number: spaced ? spaced[2].replace(/\D/g, '') : digits.slice(match.dial.length) }
}

export const formatPhone = (iso, number) => {
  const n = String(number || '').replace(/\D/g, '')
  return n ? `${(COUNTRY_BY_ISO[iso] || COUNTRY_BY_ISO.cn).code} ${n}` : ''
}

// 6–15 digits after the code, like the sign-up form
export const isValidPhone = (value) => {
  if (!value) return true
  const { number } = parsePhone(value)
  return /^\d{6,15}$/.test(number)
}

const portalCountryName = (c) => countryText(c.name)

const PhoneInput = ({ value, onChange, placeholder, disabled, ariaLabel, defaultCountry = 'cn' }) => {
  const { t } = useTranslation()
  useFlagIcons(true)
  const parsed = parsePhone(value, defaultCountry)
  // The chosen country is kept even while the number is still empty
  const [iso, setIso] = useState(parsed.iso)
  const number = parsed.number
  // Keep the picked country when it shares the saved code (e.g. Canada and the US are both +1)
  const shownIso = value && COUNTRY_BY_ISO[iso]?.dial !== COUNTRY_BY_ISO[parsed.iso]?.dial ? parsed.iso : iso

  return (
    <div className="flex items-stretch gap-1.5">
      <div className={disabled ? 'flex pointer-events-none opacity-60' : 'flex'}>
        <CountryCodeSelect
          value={shownIso}
          onChange={(next) => {
            setIso(next)
            if (number) onChange(formatPhone(next, number))
          }}
          countryName={portalCountryName}
          labels={{
            button: t('auth.codes.button'),
            search: t('auth.codes.search'),
            popular: t('auth.codes.popular'),
            all: t('auth.codes.all'),
            none: (query) => t('auth.codes.none', { query })
          }}
        />
      </div>
      <Input
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        value={number}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        className="min-w-0 flex-1"
        onChange={(e) => onChange(formatPhone(shownIso, e.target.value.replace(/\D/g, '').slice(0, 15)))}
      />
    </div>
  )
}

export default PhoneInput
