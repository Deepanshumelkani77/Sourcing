import React, { useCallback, useEffect, useRef, useState } from 'react'
import AddressMapPicker from '../suppliers/AddressMapPicker'

/*
 * Address picker for Indian buyers.
 *
 * With VITE_GOOGLE_MAPS_API_KEY set (admin/.env) it shows a Google Map with Google address search,
 * limited to India. The key needs the "Maps JavaScript API" and "Geocoding API" enabled.
 * Without a key it falls back to the built-in map with English labels, centred on India.
 *
 * Same props as AddressMapPicker; `onPick` receives any of
 * { address, city, province, country, postalCode, latitude, longitude }.
 */

export const GOOGLE_MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
const INDIA_CENTER = { lat: 22.6, lng: 79 }
const round = (n) => Math.round(Number(n) * 1e6) / 1e6
const hasPin = (lat, lng) => lat !== null && lng !== null && lat !== '' && lng !== '' && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))

// Load the Maps script once for the whole app
let loader = null
const loadGoogleMaps = () => {
  if (window.google?.maps?.Geocoder) return Promise.resolve(window.google.maps)
  if (loader) return loader
  loader = new Promise((resolve, reject) => {
    const cb = '__onGoogleMapsReady'
    window[cb] = () => resolve(window.google.maps)
    window.gm_authFailure = () => reject(new Error('Google Maps rejected the API key'))
    const s = document.createElement('script')
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_KEY)}&language=en&region=IN&callback=${cb}`
    s.async = true
    s.onerror = () => { loader = null; reject(new Error('Google Maps could not be loaded')) }
    document.head.appendChild(s)
  })
  return loader
}

// Google geocoder result → our address fields
const toFields = (result, lat, lng) => {
  const get = (type, short) => {
    const c = (result.address_components || []).find((x) => x.types.includes(type))
    return c ? (short ? c.short_name : c.long_name) : ''
  }
  const street = [get('premise'), get('street_number'), get('route')].filter(Boolean).join(' ')
  const area = [get('sublocality_level_2'), get('sublocality_level_1') || get('sublocality'), get('neighborhood')].filter(Boolean)
  const address = [street, ...area].filter(Boolean).join(', ') ||
    String(result.formatted_address || '').split(',').slice(0, 3).join(',').trim()
  return {
    address,
    city: get('locality') || get('administrative_area_level_3') || get('administrative_area_level_2'),
    province: get('administrative_area_level_1'),
    country: get('country'),
    postalCode: get('postal_code'),
    latitude: round(lat),
    longitude: round(lng)
  }
}

const PinIcon = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 21s-7-6.2-7-12a7 7 0 1114 0c0 5.8-7 12-7 12z" /><circle cx="12" cy="9" r="2.5" />
  </svg>
)

const GoogleMapPanel = ({ latitude, longitude, onPick, onClose }) => {
  const el = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const geocoderRef = useRef(null)
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [errorText, setErrorText] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const reverse = useCallback((lat, lng) => {
    setBusy(true); setMessage('')
    geocoderRef.current.geocode({ location: { lat, lng } }, (res, st) => {
      setBusy(false)
      if (st === 'OK' && res?.[0]) onPickRef.current(toFields(res[0], lat, lng))
      else {
        onPickRef.current({ latitude: round(lat), longitude: round(lng) })
        setMessage('Pin saved, but the address could not be found. Please type it in.')
      }
    })
  }, [])

  const placeMarker = useCallback((lat, lng, zoom) => {
    const g = window.google.maps
    if (!markerRef.current) {
      markerRef.current = new g.Marker({ map: mapRef.current, position: { lat, lng }, draggable: true })
      markerRef.current.addListener('dragend', (e) => reverse(e.latLng.lat(), e.latLng.lng()))
    } else markerRef.current.setPosition({ lat, lng })
    mapRef.current.panTo({ lat, lng })
    if (zoom) mapRef.current.setZoom(zoom)
  }, [reverse])

  useEffect(() => {
    let alive = true
    loadGoogleMaps().then((g) => {
      if (!alive || !el.current) return
      const pinned = hasPin(latitude, longitude)
      mapRef.current = new g.Map(el.current, {
        center: pinned ? { lat: Number(latitude), lng: Number(longitude) } : INDIA_CENTER,
        zoom: pinned ? 16 : 4,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        clickableIcons: false
      })
      geocoderRef.current = new g.Geocoder()
      if (pinned) placeMarker(Number(latitude), Number(longitude))
      mapRef.current.addListener('click', (e) => { placeMarker(e.latLng.lat(), e.latLng.lng()); reverse(e.latLng.lat(), e.latLng.lng()) })
      setStatus('ready')
    }).catch((err) => { if (alive) { setStatus('error'); setErrorText(err.message) } })
    return () => { alive = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const search = () => {
    const q = query.trim()
    if (q.length < 3 || !geocoderRef.current) return
    setBusy(true); setMessage('')
    geocoderRef.current.geocode({ address: q, componentRestrictions: { country: 'IN' } }, (res, st) => {
      setBusy(false)
      if (st === 'OK' && res?.length) setResults(res.slice(0, 6))
      else { setResults([]); setMessage('No matching address found in India.') }
    })
  }

  const choose = (r) => {
    const lat = r.geometry.location.lat(); const lng = r.geometry.location.lng()
    placeMarker(lat, lng, 17)
    onPickRef.current(toFields(r, lat, lng))
    setResults([]); setQuery(r.formatted_address)
  }

  const locate = () => {
    if (!navigator.geolocation) return setMessage('Your browser cannot share its location.')
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => { placeMarker(pos.coords.latitude, pos.coords.longitude, 17); reverse(pos.coords.latitude, pos.coords.longitude) },
      () => { setBusy(false); setMessage('Could not get your location. Allow location access or search instead.') },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  return (
    <div className="isolate mt-3 rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="relative z-10 flex flex-col gap-2 border-b border-gray-100 p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <input value={query} onChange={(e) => setQuery(e.target.value)} disabled={status !== 'ready'}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search() } }}
            placeholder="Search an address, area or landmark in India, then press Enter"
            className="w-full rounded-lg border border-gray-300 py-2 pl-3 pr-20 text-sm focus:border-[#F41703] focus:outline-none focus:ring-2 focus:ring-[#F41703]/20 disabled:bg-gray-50" />
          <button type="button" onClick={search} disabled={status !== 'ready'} className="absolute right-1 top-1 rounded-md bg-[#F41703] px-3 py-1 text-xs font-semibold text-white disabled:opacity-50">Search</button>
          {results.length > 0 && (
            <ul className="absolute left-0 right-0 top-full z-[1000] mt-1 max-h-64 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
              {results.map((r) => (
                <li key={r.place_id}>
                  <button type="button" onClick={() => choose(r)} className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-red-50">
                    <span className="mt-0.5 text-[#F41703]"><PinIcon /></span><span className="text-gray-700">{r.formatted_address}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={locate} disabled={status !== 'ready'} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">Use my location</button>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1.5 text-xs font-semibold text-gray-500 hover:bg-gray-100" aria-label="Close map">✕</button>
        </div>
      </div>
      <div className="relative">
        <div ref={el} className="h-72 w-full sm:h-80" />
        {status === 'loading' && <div className="absolute inset-0 flex items-center justify-center bg-gray-50 text-sm text-gray-500">Loading Google Maps…</div>}
        {status === 'error' && <div className="absolute inset-0 flex items-center justify-center bg-red-50 p-4 text-center text-sm text-red-700">{errorText}. Check the API key in admin/.env.</div>}
        {busy && status === 'ready' && <div className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-gray-700 shadow">Finding address…</div>}
      </div>
      <p className="rounded-b-xl bg-gray-50 px-3 py-2 text-xs text-gray-500">{message || 'Click the map or drag the pin to the exact location. The address fields are filled in for you – please check them.'}</p>
    </div>
  )
}

const GoogleAddressPicker = ({ latitude, longitude, country, onPick, onClear, disabled }) => {
  const [open, setOpen] = useState(false)
  if (!GOOGLE_MAPS_KEY) {
    return <AddressMapPicker region="in" latitude={latitude} longitude={longitude} country={country} onPick={onPick} onClear={onClear} disabled={disabled} />
  }
  const pinned = hasPin(latitude, longitude)
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={disabled} onClick={() => setOpen((o) => !o)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${open ? 'bg-gray-800 text-white' : 'bg-red-50 text-[#F41703] hover:bg-red-100'}`}>
          <PinIcon />{open ? 'Hide map' : pinned ? 'Change pin on Google Maps' : 'Pick location on Google Maps'}
        </button>
        {pinned && (
          <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700">
            <span className="font-semibold">✓ Pinned on map</span>
            <span className="font-mono text-[11px]">{Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)}</span>
            {!disabled && <button type="button" onClick={onClear} className="font-semibold text-emerald-800 hover:text-red-600">Remove</button>}
          </span>
        )}
        {!pinned && !open && <span className="text-xs text-gray-400">or type the address above</span>}
      </div>
      {open && <GoogleMapPanel latitude={latitude} longitude={longitude} onPick={onPick} onClose={() => setOpen(false)} />}
    </div>
  )
}

export default GoogleAddressPicker
