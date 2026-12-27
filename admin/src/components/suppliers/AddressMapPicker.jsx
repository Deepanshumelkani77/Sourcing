import React, { useCallback, useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CHINA_PROVINCES } from '../../utils/supplierConstants'
import { Button, cx, toast } from './ui'

// Admin copy of the supplier portal map picker (frontend/src/pages/supplier/portal/AddressMapPicker.jsx)
const tx = (s) => s
const Icon = ({ d, className = 'h-5 w-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {[].concat(d).map((p) => <path key={p} d={p} />)}
  </svg>
)

/*
 * Map picker for an address, built on OpenStreetMap (free, no API key).
 * Suppliers can search for a place, click the map, drag the pin or use their current
 * location; the address, city, province, country and postal code are then filled in.
 * Address lookups use the public Nominatim service, so searches are debounced and
 * only one request runs at a time (its usage policy allows about one per second).
 */

const NOMINATIM = 'https://nominatim.openstreetmap.org'
const PIN_ICONS = {
  pin: ['M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z', 'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z'],
  search: ['M21 21l-4.3-4.3', 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z'],
  locate: ['M12 2v3', 'M12 19v3', 'M2 12h3', 'M19 12h3', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z'],
  close: ['M6 6l12 12', 'M18 6 6 18']
}

// Red teardrop pin drawn with CSS, so no marker image files are needed
const pinIcon = L.divIcon({
  className: '',
  html: '<div style="position:relative;width:30px;height:42px"><div style="position:absolute;left:3px;top:0;width:24px;height:24px;border-radius:50% 50% 50% 0;background:#F41703;transform:rotate(-45deg);box-shadow:0 2px 6px rgba(0,0,0,.35);border:2px solid #fff"></div><div style="position:absolute;left:11px;top:8px;width:8px;height:8px;border-radius:50%;background:#fff"></div></div>',
  iconSize: [30, 42],
  iconAnchor: [15, 30]
})

// The admin country field is free text, so the name from the map is used as it is
const matchCountry = (name) => name || ''
const matchProvince = (country, name) => {
  if (!name) return ''
  if (country !== 'China') return name
  const clean = String(name).replace(/\s+(Province|Municipality|Autonomous Region|Special Administrative Region|SAR)$/i, '').trim()
  return CHINA_PROVINCES.find((p) => p.toLowerCase() === clean.toLowerCase() || clean.toLowerCase().startsWith(p.toLowerCase())) || clean
}

// Nominatim result → the address fields used in the portal forms
export const toAddressFields = (r) => {
  const a = r.address || {}
  const country = matchCountry(a.country)
  const city = a.city || a.town || a.village || a.municipality || a.county || ''
  const street = [a.house_number, a.road].filter(Boolean).join(' ')
  const area = [a.neighbourhood || a.quarter, a.suburb || a.city_district || a.district].filter(Boolean)
  const address = [street || a.amenity || a.building || a.industrial, ...area].filter(Boolean).join(', ') ||
    String(r.display_name || '').split(',').slice(0, 3).join(',').trim()
  return {
    address,
    city: city.replace(/\s+City$/i, ''),
    province: matchProvince(country, a.state || a.province || a.region),
    country,
    postalCode: a.postcode || '',
    latitude: Math.round(Number(r.lat) * 1e6) / 1e6,
    longitude: Math.round(Number(r.lon) * 1e6) / 1e6
  }
}

const fetchJson = async (path, signal) => {
  const res = await fetch(`${NOMINATIM}${path}`, { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error('Lookup failed')
  return res.json()
}

// Optional region presets. 'in' = India: English-labelled map, starts on India, searches Indian addresses only
const REGIONS = {
  in: { center: [22.6, 79], zoom: 4, countrycodes: 'in', placeholder: 'Search for an address, area or landmark in India' }
}
const ENGLISH_TILES = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
  attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'
}

const hasPin = (lat, lng) => Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && lat !== null && lng !== null && lat !== '' && lng !== ''

const MapPanel = ({ latitude, longitude, country, onPick, onClose, region }) => {
  const preset = REGIONS[region]
  const mapEl = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const lookupRef = useRef(null)
  // Map events are bound once, so they call the latest onPick through a ref
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick
  const [query, setQuery] = useState('')
  // Set when a result is chosen, so showing its name in the box does not search again
  const skipSearchRef = useRef(false)
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [locating, setLocating] = useState(false)

  const placeMarker = useCallback((lat, lng, zoom) => {
    const map = mapRef.current
    if (!map) return
    if (markerRef.current) markerRef.current.setLatLng([lat, lng])
    else {
      markerRef.current = L.marker([lat, lng], { icon: pinIcon, draggable: true, autoPan: true }).addTo(map)
      markerRef.current.on('dragend', () => {
        const p = markerRef.current.getLatLng()
        reverse(p.lat, p.lng)
      })
    }
    map.setView([lat, lng], zoom ?? Math.max(map.getZoom(), 16))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Looks up the address at a point and passes it up
  const reverse = useCallback(async (lat, lng) => {
    lookupRef.current?.abort()
    const ctrl = new AbortController()
    lookupRef.current = ctrl
    setResolving(true)
    try {
      const r = await fetchJson(`/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=en&lat=${lat}&lon=${lng}`, ctrl.signal)
      if (r.error) throw new Error(r.error)
      onPickRef.current({ ...toAddressFields(r), latitude: Math.round(lat * 1e6) / 1e6, longitude: Math.round(lng * 1e6) / 1e6 })
    } catch (err) {
      if (err.name === 'AbortError') return
      // Keep the pin even if the address could not be looked up
      onPickRef.current({ latitude: Math.round(lat * 1e6) / 1e6, longitude: Math.round(lng * 1e6) / 1e6 })
      toast(tx('Pin saved, but the address could not be found. Please type it in.'), 'error')
    } finally {
      if (lookupRef.current === ctrl) setResolving(false)
    }
  }, [])

  // Create the map once
  useEffect(() => {
    const pinned = hasPin(latitude, longitude)
    const start = pinned ? [Number(latitude), Number(longitude)] : preset ? preset.center : country === 'China' || !country ? [32.5, 112] : [20, 0]
    const zoom = pinned ? 16 : preset ? preset.zoom : country === 'China' || !country ? 4 : 2
    const map = L.map(mapEl.current, { zoomControl: true, attributionControl: true }).setView(start, zoom)
    if (preset) {
      L.tileLayer(ENGLISH_TILES.url, { maxZoom: 19, attribution: ENGLISH_TILES.attribution }).addTo(map)
    } else {
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
      }).addTo(map)
    }
    mapRef.current = map
    if (hasPin(latitude, longitude)) placeMarker(Number(latitude), Number(longitude), 16)
    map.on('click', (e) => {
      placeMarker(e.latlng.lat, e.latlng.lng)
      reverse(e.latlng.lat, e.latlng.lng)
    })
    // The panel animates open, so measure again once it has its size
    const t = setTimeout(() => map.invalidateSize(), 150)
    return () => {
      clearTimeout(t)
      lookupRef.current?.abort()
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Search suggestions while typing (debounced)
  useEffect(() => {
    const q = query.trim()
    if (skipSearchRef.current) { skipSearchRef.current = false; return }
    if (q.length < 3) { setResults([]); return }
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      setSearching(true)
      try {
        const data = await fetchJson(`/search?format=jsonv2&addressdetails=1&limit=6&accept-language=en${preset ? `&countrycodes=${preset.countrycodes}` : ''}&q=${encodeURIComponent(q)}`, ctrl.signal)
        setResults(Array.isArray(data) ? data : [])
      } catch (err) {
        if (err.name !== 'AbortError') setResults([])
      } finally {
        setSearching(false)
      }
    }, 700)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [query])

  const choose = (r) => {
    const lat = Number(r.lat)
    const lng = Number(r.lon)
    placeMarker(lat, lng, 17)
    onPickRef.current(toAddressFields(r))
    setResults([])
    skipSearchRef.current = true
    setQuery(r.display_name)
  }

  const locate = () => {
    if (!navigator.geolocation) return toast(tx('Your browser cannot share its location.'), 'error')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        placeMarker(pos.coords.latitude, pos.coords.longitude, 17)
        reverse(pos.coords.latitude, pos.coords.longitude)
      },
      () => {
        setLocating(false)
        toast(tx('Could not get your location. Allow location access or search instead.'), 'error')
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  // isolate: keeps Leaflet's high z-index layers from covering the sticky site header
  return (
    <div className="isolate mt-3 rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="relative z-10 flex flex-col gap-2 border-b border-gray-100 p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><Icon d={PIN_ICONS.search} className="h-4 w-4" /></span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={preset ? preset.placeholder : tx('Search for your company, street or industrial park')}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (results[0]) choose(results[0]) } }}
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm focus:border-[#F41703] focus:outline-none focus:ring-2 focus:ring-[#F41703]/20" />
          {(results.length > 0 || searching) && (
            <ul className="absolute left-0 right-0 top-full z-[1000] mt-1 max-h-64 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
              {searching && results.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">{tx('Searching…')}</li>}
              {results.map((r) => (
                <li key={r.place_id}>
                  <button type="button" onClick={() => choose(r)} className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-red-50">
                    <span className="mt-0.5 text-[#F41703]"><Icon d={PIN_ICONS.pin} className="h-4 w-4" /></span>
                    <span className="text-gray-700">{r.display_name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={locate} loading={locating}>
            <Icon d={PIN_ICONS.locate} className="h-4 w-4" />{tx('Use my location')}
          </Button>
          {onClose && (
            <Button variant="ghost" size="sm" onClick={onClose} aria-label={tx('Close map')}>
              <Icon d={PIN_ICONS.close} className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
      <div className="relative z-0 overflow-hidden">
        <div ref={mapEl} className="h-72 w-full sm:h-80" style={{ zIndex: 0 }} />
        {resolving && (
          <div className="absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-gray-700 shadow">
            {tx('Finding address…')}
          </div>
        )}
      </div>
      <p className="rounded-b-xl bg-gray-50 px-3 py-2 text-xs text-gray-500">
        {tx('Click the map or drag the pin to your exact location. The address fields are filled in for you – please check them.')}
      </p>
    </div>
  )
}

/**
 * Button + collapsible map. `onPick` receives any of
 * { address, city, province, country, postalCode, latitude, longitude }.
 */
const AddressMapPicker = ({ latitude, longitude, country, onPick, onClear, disabled, region, inline = false }) => {
  const [open, setOpen] = useState(false)
  const pinned = hasPin(latitude, longitude)
  // Inline: the map is always shown next to the typed address, no button needed
  if (inline) {
    return (
      <div>
        {!disabled && <MapPanel latitude={latitude} longitude={longitude} country={country} onPick={onPick} region={region} />}
        {pinned && (
          <span className="mt-2 inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700">
            <span className="font-semibold">✓ {tx('Pinned on map')}</span>
            <span className="font-mono text-[11px]">{Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)}</span>
            {!disabled && <button type="button" onClick={onClear} className="font-semibold text-emerald-800 hover:text-red-600">{tx('Remove')}</button>}
          </span>
        )}
      </div>
    )
  }
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={disabled} onClick={() => setOpen((o) => !o)}
          className={cx('inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50',
            open ? 'bg-gray-800 text-white' : 'bg-red-50 text-[#F41703] hover:bg-red-100')}>
          <Icon d={PIN_ICONS.pin} className="h-4 w-4" />
          {open ? tx('Hide map') : pinned ? tx('Change pin on map') : tx('Pick location on map')}
        </button>
        {pinned && (
          <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700">
            <span className="font-semibold">✓ {tx('Pinned on map')}</span>
            <a href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`} target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] underline">
              {Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)}
            </a>
            {!disabled && <button type="button" onClick={onClear} className="font-semibold text-emerald-800 hover:text-red-600">{tx('Remove')}</button>}
          </span>
        )}
        {!pinned && !open && <span className="text-xs text-gray-400">{tx('or type the address above')}</span>}
      </div>
      {open && <MapPanel latitude={latitude} longitude={longitude} country={country} onPick={onPick} onClose={() => setOpen(false)} region={region} />}
    </div>
  )
}

export default AddressMapPicker
