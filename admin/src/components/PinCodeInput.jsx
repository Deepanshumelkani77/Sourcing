import React, { useState } from 'react'

const PinCodeInput = ({ id, value, onChange, onAutoFill, className }) => {
  const [pincodes, setPincodes] = useState([])
  const [show, setShow] = useState(false)

  const fetchList = async () => {
    if (pincodes.length) return
    try {
      const res = await fetch('https://cdn.jsdelivr.net/gh/iaseth/pincodes-india@master/pincodes.json')
      const data = await res.json()
      setPincodes(data.pincodes || [])
    } catch (e) {
      console.error('Error fetching pincodes:', e)
    }
  }

  const lookup = async (pin) => {
    if (!/^\d{6}$/.test(pin)) return
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`)
      const data = await res.json()
      const office = data?.[0]?.PostOffice?.find((o) => o.District) || data?.[0]?.PostOffice?.[0]
      if (office) {
        onAutoFill?.({
          city: office.District || '',
          state: office.State || '',
          country: office.Country || 'India'
        })
        return
      }
    } catch (e) {
      console.error('Pincode lookup failed:', e)
    }
    // Fallback source
    try {
      const res = await fetch(`https://api.zippopotam.us/in/${pin}`)
      if (!res.ok) return
      const data = await res.json()
      const place = data?.places?.[0]
      if (place) {
        onAutoFill?.({ city: place['place name'] || '', state: place.state || '', country: place.country || 'India' })
      }
    } catch (e) {
      console.error('Pincode fallback lookup failed:', e)
    }
  }

  const matches = pincodes.filter((pin) => pin.includes(value || '')).slice(0, 50)

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={value ?? ''}
        placeholder="Search PIN code"
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6)
          onChange(v)
          setShow(true)
          if (/^\d{6}$/.test(v)) lookup(v)
        }}
        onFocus={() => {
          fetchList()
          setShow(true)
        }}
        onBlur={() => setTimeout(() => setShow(false), 150)}
        className={className}
      />
      {show && (
        <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {matches.length === 0 ? (
            <div className="p-3 text-sm text-gray-500">{pincodes.length ? 'No PIN codes found' : 'Loading PIN codes...'}</div>
          ) : (
            matches.map((pin) => (
              <div
                key={pin}
                onMouseDown={() => {
                  onChange(pin)
                  setShow(false)
                  lookup(pin)
                }}
                className={`cursor-pointer border-b border-gray-100 px-4 py-2.5 text-sm last:border-0 hover:bg-gray-50 ${pin === value ? 'bg-orange-50 font-medium' : ''}`}
              >
                {pin}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default PinCodeInput
