import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import { AppContext } from '../context/AppContext'
import { getMyActivity, updateMyProfile, changeMyPassword } from '../services/authApi'
import PhoneInput, { isValidPhone } from './supplier/portal/PhoneInput'
import { getUserOrders } from '../services/orderApi'
import { getUserContainers } from '../services/containerApi'
import OrderTracking from '../components/OrderTracking'
import ReportIssue from '../components/ReportIssue'
import ReviewModal from '../components/ReviewModal'

const REFRESH_MS = 30000 // silent refresh so status changes appear live

// Order journey, in sequence. Index is used for progress bars.
const ORDER_STAGES = [
  { key: 'Order Placed', short: 'Placed', bar: 'bg-slate-400', pill: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
  { key: 'Under Agreement Signing', short: 'Agreement', bar: 'bg-indigo-500', pill: 'bg-indigo-50 text-indigo-700', dot: 'bg-indigo-500' },
  { key: 'Under Sample Approval', short: 'Sample', bar: 'bg-cyan-500', pill: 'bg-cyan-50 text-cyan-700', dot: 'bg-cyan-500' },
  { key: 'Under Production', short: 'Production', bar: 'bg-blue-500', pill: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500' },
  { key: 'Under Manufacturing', short: 'Manufacturing', bar: 'bg-blue-500', pill: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500' },
  { key: 'Under Inspection', short: 'Inspection', bar: 'bg-yellow-400', pill: 'bg-yellow-50 text-yellow-800', dot: 'bg-yellow-400' },
  { key: 'Under Packing', short: 'Packing', bar: 'bg-orange-400', pill: 'bg-orange-50 text-orange-700', dot: 'bg-orange-400' },
  { key: 'Transportation to Shipping Port/Airport', short: 'To port', bar: 'bg-purple-500', pill: 'bg-purple-50 text-purple-700', dot: 'bg-purple-500' },
  { key: 'Under Delivery', short: 'Delivery', bar: 'bg-teal-500', pill: 'bg-teal-50 text-teal-700', dot: 'bg-teal-500' },
  { key: 'Delivered', short: 'Delivered', bar: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
]

// Container journey, in sequence. Matches Container schema statuses.
const CONTAINER_STAGES = [
  { key: 'Goods Under Stuffing', short: 'Stuffing', bar: 'bg-slate-400', pill: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
  { key: 'Container Loaded', short: 'Loaded', bar: 'bg-blue-500', pill: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500' },
  { key: 'Under Shipment', short: 'Shipment', bar: 'bg-indigo-500', pill: 'bg-indigo-50 text-indigo-700', dot: 'bg-indigo-500' },
  { key: 'Arrival Port Added', short: 'Arrival', bar: 'bg-purple-500', pill: 'bg-purple-50 text-purple-700', dot: 'bg-purple-500' },
  { key: 'Custom Clearance', short: 'Clearance', bar: 'bg-pink-500', pill: 'bg-pink-50 text-pink-700', dot: 'bg-pink-500' },
  { key: 'Under Transportation', short: 'Transport', bar: 'bg-teal-500', pill: 'bg-teal-50 text-teal-700', dot: 'bg-teal-500' },
  { key: 'Completed', short: 'Completed', bar: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
]

const orderStageIndex = (status) => {
  const i = ORDER_STAGES.findIndex((s) => s.key.toLowerCase() === String(status || '').toLowerCase())
  return i === -1 ? 0 : i
}

const containerStageIndex = (status) => {
  const i = CONTAINER_STAGES.findIndex((s) => s.key.toLowerCase() === String(status || '').toLowerCase())
  return i === -1 ? 0 : i
}

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
    : '-'

const formatMoney = (value) => `$${Number(value || 0).toLocaleString()}`

/* Keyframes live here so no Tailwind config change is needed */
const styles = `
@keyframes sbBob { 0%,100% { transform: translateY(0) rotate(-1.5deg) } 50% { transform: translateY(-5px) rotate(1.5deg) } }
@keyframes sbFly { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-7px) } }
@keyframes sbWave { from { transform: translateX(0) } to { transform: translateX(-50%) } }
@keyframes sbCloud { from { transform: translateX(-30%) } to { transform: translateX(520%) } }
@keyframes sbBurst { 0% { transform: translate(-50%,-50%) scale(.5); opacity: .9 } 100% { transform: translate(-50%,-50%) scale(3.2); opacity: 0 } }
@keyframes sbPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(56,189,248,.55) } 50% { box-shadow: 0 0 0 7px rgba(56,189,248,0) } }
@keyframes sbPop { from { opacity: 0; transform: translateY(-6px) scale(.95) } to { opacity: 1; transform: none } }
@keyframes sbFade { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
.sb-bob { animation: sbBob 3s ease-in-out infinite }
.sb-fly { animation: sbFly 2.2s ease-in-out infinite }
.sb-wave-1 { animation: sbWave 9s linear infinite }
.sb-wave-2 { animation: sbWave 5.5s linear infinite }
.sb-cloud { animation: sbCloud 26s linear infinite }
.sb-burst { animation: sbBurst 1.2s ease-out 2 }
.sb-pulse { animation: sbPulse 1.8s infinite }
.sb-pop { animation: sbPop .35s ease-out both }
.sb-fade { opacity: 0; animation: sbFade .5s ease-out forwards }
@media (prefers-reduced-motion: reduce) {
  .sb-bob, .sb-fly, .sb-wave-1, .sb-wave-2, .sb-cloud, .sb-burst, .sb-pulse, .sb-pop, .sb-fade { animation: none !important; opacity: 1 }
}
`

const ShipIcon = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <rect x="5" y="9.5" width="4" height="4.5" rx=".5" opacity=".95" />
    <rect x="10" y="7" width="4" height="7" rx=".5" />
    <rect x="15" y="10.5" width="4" height="3.5" rx=".5" opacity=".95" />
    <path d="M2 15h20l-3 5H5z" />
  </svg>
)

const PlaneIcon = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 24 24" className={`${className} rotate-90`} fill="currentColor" aria-hidden="true">
    <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-1.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-4.5l8 1.5z" />
  </svg>
)

const Wave = ({ className, fill }) => (
  <div className={`absolute left-0 bottom-0 w-[200%] ${className}`}>
    <svg viewBox="0 0 1200 40" preserveAspectRatio="none" className="w-full h-8 block">
      <path
        d="M0 20 Q 75 0 150 20 T 300 20 T 450 20 T 600 20 T 750 20 T 900 20 T 1050 20 T 1200 20 V40 H0Z"
        fill={fill}
      />
    </svg>
  </div>
)

/* ------------------------------------------------------------------ */
/*  Shipment card: click the arrow to open the animated status panel    */
/* ------------------------------------------------------------------ */
const ShipmentCard = ({ container }) => {
  const [open, setOpen] = useState(false)
  const [sailed, setSailed] = useState(false) // drives the "ship sails in" animation each time it opens
  const [showFull, setShowFull] = useState(false)
  const [justUpdated, setJustUpdated] = useState(false)
  const prev = useRef(container.currentStatus)

  const idx = containerStageIndex(container.currentStatus)
  const stage = CONTAINER_STAGES[idx]
  const delivered = idx === CONTAINER_STAGES.length - 1
  const progress = (idx / (CONTAINER_STAGES.length - 1)) * 100

  // Adjust these field names to match your container schema
  const mode = String(container.shippingType || container.transportMode || container.mode || '')
  const isAir = /air/i.test(mode)
  const title =
    container.containerNumber || container.containerNo || `Container ${String(container._id).slice(-6).toUpperCase()}`
  const origin = container.origin || container.portOfLoading
  const destination = container.destination || container.portOfDischarge
  const eta = container.eta || container.estimatedArrival
  const Vehicle = isAir ? PlaneIcon : ShipIcon
  const panelId = `shipment-panel-${container._id}`

  useEffect(() => {
    if (!open) {
      setSailed(false)
      return
    }
    const t = setTimeout(() => setSailed(true), 180)
    return () => clearTimeout(t)
  }, [open])

  // Flash when the status changes after the first render
  useEffect(() => {
    if (prev.current !== container.currentStatus) {
      prev.current = container.currentStatus
      setJustUpdated(true)
      const t = setTimeout(() => setJustUpdated(false), 6000)
      return () => clearTimeout(t)
    }
  }, [container.currentStatus])

  const shipLeft = 6 + progress * 0.88 // keep the vehicle inside the scene

  return (
    <article
      className={`rounded-2xl border bg-white transition-all duration-300 ${
        open ? 'border-sky-300 shadow-lg' : 'border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300'
      }`}
    >
      {/* Header (the whole row is the toggle) */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full text-left px-5 sm:px-6 py-4 flex items-center gap-4 rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        <span
          className={`shrink-0 w-12 h-12 rounded-xl flex items-center justify-center ${
            delivered ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-900 text-sky-300'
          }`}
        >
          <Vehicle className="w-7 h-7" />
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-slate-900">{title}</span>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${stage.pill}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${stage.dot}`} />
              {container.currentStatus || stage.key}
            </span>
            {justUpdated && (
              <span className="sb-pop inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                Status updated
              </span>
            )}
          </span>
          <span className="block text-sm text-slate-500 mt-1">
            {origin || destination ? `${origin || 'Origin'} to ${destination || 'Destination'}` : isAir ? 'Air freight' : 'Sea freight'}
            {eta ? `  |  Arrives ${formatDate(eta)}` : ''}
          </span>
          <span className="flex gap-0.5 mt-2.5" aria-hidden="true">
            {CONTAINER_STAGES.map((s, i) => (
              <span
                key={s.key}
                className={`h-1 flex-1 max-w-[2.5rem] rounded-full transition-colors duration-700 ${i <= idx ? stage.bar : 'bg-slate-200'}`}
              />
            ))}
          </span>
        </span>

        <span
          className={`shrink-0 w-10 h-10 rounded-full border flex items-center justify-center transition-all duration-300 ${
            open ? 'bg-slate-900 border-slate-900 text-white rotate-180' : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </span>
      </button>

      {/* Expandable panel */}
      <div
        id={panelId}
        aria-hidden={!open}
        className={`grid transition-[grid-template-rows] duration-500 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
      >
        <div className="overflow-hidden">
          <div className={`px-4 sm:px-6 pb-6 pt-1 transition-opacity duration-500 ${open ? 'opacity-100' : 'opacity-0'}`}>
            {/* Scene */}
            <div
              className={`relative h-44 rounded-xl overflow-hidden ${
                isAir
                  ? 'bg-gradient-to-b from-sky-600 via-sky-500 to-sky-300'
                  : 'bg-gradient-to-b from-slate-900 via-sky-900 to-sky-800'
              }`}
            >
              {/* glow + clouds */}
              <div className="absolute top-5 right-8 w-14 h-14 rounded-full bg-amber-200/80 blur-sm shadow-[0_0_50px_14px_rgba(253,230,138,.35)]" />
              <div className="sb-cloud absolute top-8 left-0 w-20 h-5 rounded-full bg-white/20 blur-[2px]" />
              <div className="sb-cloud absolute top-16 left-0 w-28 h-6 rounded-full bg-white/15 blur-[2px]" style={{ animationDelay: '-12s' }} />

              {/* start / end markers */}
              <span className="absolute left-4 top-3 text-xs text-white/70">{origin || 'Placed'}</span>
              <span className="absolute right-4 bottom-12 text-xs text-white/70 hidden sm:block">{destination || 'Delivered'}</span>

              {/* vehicle */}
              <div
                className="absolute z-10 transition-[left] duration-[2200ms] ease-[cubic-bezier(.45,.05,.2,1)]"
                style={{ left: `${sailed ? shipLeft : 6}%`, bottom: isAir ? '3.5rem' : '1.6rem' }}
              >
                <div className="relative -translate-x-1/2">
                  {/* floating label */}
                  <span className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-medium bg-white text-slate-900 px-2.5 py-1 rounded-full shadow">
                    {stage.short}
                    <span className="absolute left-1/2 -bottom-1 w-2 h-2 -translate-x-1/2 rotate-45 bg-white" />
                  </span>
                  {justUpdated && (
                    <span className="sb-burst absolute left-1/2 top-1/2 w-12 h-12 rounded-full border-2 border-emerald-300" />
                  )}
                  {/* wake trail */}
                  {!delivered && sailed && (
                    <span
                      className="absolute right-full top-1/2 h-1.5 w-24 -mr-3 rounded-full bg-gradient-to-l from-white/50 to-transparent"
                      aria-hidden="true"
                    />
                  )}
                  <div className={`${delivered || !sailed ? '' : isAir ? 'sb-fly' : 'sb-bob'} text-white drop-shadow-[0_6px_10px_rgba(0,0,0,.35)]`}>
                    <Vehicle className="w-14 h-14" />
                  </div>
                </div>
              </div>

              {/* sea */}
              {!isAir ? (
                <>
                  <Wave className="sb-wave-1 opacity-60" fill="#0ea5e9" />
                  <Wave className="sb-wave-2" fill="#0c4a6e" />
                </>
              ) : (
                <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white/40 to-transparent" />
              )}
            </div>

            {/* Current status summary */}
            <div className="flex flex-wrap items-center justify-between gap-3 mt-5">
              <div>
                <p className="text-sm text-slate-500">Current status</p>
                <p className="text-lg font-semibold text-slate-900">{container.currentStatus || stage.key}</p>
              </div>
              <p className="text-sm text-slate-500">
                Step <span className="font-semibold text-slate-900">{idx + 1}</span> of {CONTAINER_STAGES.length}
              </p>
            </div>

            {/* Container Details */}
            <div className="mt-5 p-4 bg-slate-50 rounded-lg">
              <h4 className="text-sm font-semibold text-slate-900 mb-3">Container Details</h4>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {container.blNo && (
                  <div>
                    <p className="text-slate-500">BL No.</p>
                    <p className="font-medium text-slate-800">{container.blNo}</p>
                  </div>
                )}
                {container.vesselName && (
                  <div>
                    <p className="text-slate-500">Vessel Name</p>
                    <p className="font-medium text-slate-800">{container.vesselName}</p>
                  </div>
                )}
                {container.voyageNo && (
                  <div>
                    <p className="text-slate-500">Voyage No.</p>
                    <p className="font-medium text-slate-800">{container.voyageNo}</p>
                  </div>
                )}
                {container.pol && (
                  <div>
                    <p className="text-slate-500">POL (Port of Loading)</p>
                    <p className="font-medium text-slate-800">{container.pol}</p>
                  </div>
                )}
                {container.etd && (
                  <div>
                    <p className="text-slate-500">ETD</p>
                    <p className="font-medium text-slate-800">{formatDate(container.etd)}</p>
                  </div>
                )}
                {container.pod && (
                  <div>
                    <p className="text-slate-500">POD (Port of Discharge)</p>
                    <p className="font-medium text-slate-800">{container.pod}</p>
                  </div>
                )}
                {container.eta && (
                  <div>
                    <p className="text-slate-500">ETA</p>
                    <p className="font-medium text-slate-800">{formatDate(container.eta)}</p>
                  </div>
                )}
                {container.containerNo && (
                  <div>
                    <p className="text-slate-500">Container No.</p>
                    <p className="font-medium text-slate-800">{container.containerNo}</p>
                  </div>
                )}
                {container.sealNo && (
                  <div>
                    <p className="text-slate-500">Seal No.</p>
                    <p className="font-medium text-slate-800">{container.sealNo}</p>
                  </div>
                )}
                {container.transitRoute && (
                  <div className="col-span-2">
                    <p className="text-slate-500">Transit Route</p>
                    <p className="font-medium text-slate-800">{container.transitRoute}</p>
                  </div>
                )}
                {container.noOfShippers !== undefined && (
                  <div>
                    <p className="text-slate-500">No. of Shippers</p>
                    <p className="font-medium text-slate-800">{container.noOfShippers}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Shipper/Exporter Information */}
            {container.shippers && container.shippers.length > 0 && (
              <div className="mt-4 p-4 bg-slate-50 rounded-lg">
                <h4 className="text-sm font-semibold text-slate-900 mb-3">Shipper/Exporter Information</h4>
                <div className="space-y-3">
                  {container.shippers.map((shipper, idx) => (
                    <div key={idx} className="border-b border-slate-200 pb-3 last:border-0 last:pb-0">
                      <p className="font-medium text-slate-800 text-sm">{shipper.name || `Shipper ${idx + 1}`}</p>
                      <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
                        {shipper.address && (
                          <div className="col-span-2">
                            <p className="text-slate-500">Address</p>
                            <p className="text-slate-700">{shipper.address}</p>
                          </div>
                        )}
                        {shipper.contactPerson && (
                          <div>
                            <p className="text-slate-500">Contact Person</p>
                            <p className="text-slate-700">{shipper.contactPerson}</p>
                          </div>
                        )}
                        {shipper.contactNo && (
                          <div>
                            <p className="text-slate-500">Contact No.</p>
                            <p className="text-slate-700">{shipper.contactNo}</p>
                          </div>
                        )}
                        {shipper.country && (
                          <div>
                            <p className="text-slate-500">Country</p>
                            <p className="text-slate-700">{shipper.country}</p>
                          </div>
                        )}
                        {shipper.district && (
                          <div>
                            <p className="text-slate-500">District</p>
                            <p className="text-slate-700">{shipper.district}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Step list, revealed one by one after opening */}
            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 mt-4">
              {CONTAINER_STAGES.map((s, i) => {
                const done = i < idx || (i === idx && delivered)
                const current = i === idx && !delivered
                return (
                  <li
                    key={s.key}
                    className={`flex lg:flex-col items-center lg:items-start gap-3 rounded-lg border px-3 py-3 transition-all duration-500 ${
                      sailed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                    } ${
                      current ? 'border-sky-300 bg-sky-50' : done ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-white'
                    }`}
                    style={{ transitionDelay: sailed ? `${300 + i * 90}ms` : '0ms' }}
                  >
                    <span
                      className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold ${
                        done
                          ? 'bg-emerald-500 text-white'
                          : current
                          ? 'bg-sky-500 text-white sb-pulse'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {done ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      ) : (
                        i + 1
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-sm font-medium ${current ? 'text-sky-900' : done ? 'text-slate-800' : 'text-slate-400'}`}>
                        {s.short}
                      </span>
                      <span className={`block text-xs ${current ? 'text-sky-700' : done ? 'text-emerald-700' : 'text-slate-400'}`}>
                        {done ? 'Completed' : current ? 'In progress' : 'Upcoming'}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ol>

            {/* Your original tracking component, on demand */}
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => setShowFull((v) => !v)}
                className="text-sm font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-md hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 transition-colors"
              >
                {showFull ? 'Hide full tracking details' : 'Show full tracking details'}
              </button>
            </div>
            {showFull && open && (
              <div className="mt-2 border-t border-slate-100">
                <OrderTracking container={container} />
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}

/* ------------------------------------------------------------------ */
/* Dashboard building blocks                                           */
/* ------------------------------------------------------------------ */

const WHATSAPP = 'https://wa.me/919999122522'
const BRAND = 'bg-gradient-to-r from-[#F41703] to-[#F97316]'
const FIELD = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#F41703] focus:ring-2 focus:ring-[#F41703]/15 disabled:bg-slate-50 disabled:text-slate-500'
const LBL = 'mb-1.5 block text-xs font-semibold text-slate-600'

const P = {
  home: 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  bag: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z',
  ship: 'M3 17l2 4h14l2-4M5 17l1-6h12l1 6M9 11V5h6v6M12 2v3',
  doc: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.6a1 1 0 01.7.3l5.4 5.4a1 1 0 01.3.7V19a2 2 0 01-2 2z',
  lifebuoy: 'M12 21a9 9 0 100-18 9 9 0 000 18zm0-5a4 4 0 100-8 4 4 0 000 8zM5.6 5.6l3.6 3.6m5.6 5.6l3.6 3.6m0-12.8l-3.6 3.6m-5.6 5.6l-3.6 3.6',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3z',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
  close: 'M6 18L18 6M6 6l12 12',
  alert: 'M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  check: 'M5 13l4 4L19 7',
  arrow: 'M14 5l7 7m0 0l-7 7m7-7H3',
  refresh: 'M4 4v5h.6m14.8 2A8 8 0 004.6 9M4.6 9H9m11 11v-5h-.6m0 0a8 8 0 01-15.4-2m15.4 2H15',
  chat: 'M7 8h10M7 12h6m-9 8l4-4h10a2 2 0 002-2V6a2 2 0 00-2-2H4a2 2 0 00-2 2v14z',
  phone: 'M3 5a2 2 0 012-2h3.3a1 1 0 011 .7l1.5 4.5a1 1 0 01-.5 1.2l-2.3 1.1a11 11 0 005.5 5.5l1.1-2.3a1 1 0 011.2-.5l4.5 1.5a1 1 0 01.7 1V19a2 2 0 01-2 2h-1C9.7 21 3 14.3 3 6V5z',
  lock: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  sparkle: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.3 6.9L22 12l-6.7 2.1L13 21l-2.3-6.9L4 12l6.7-2.1L13 3z',
  flask: 'M9 3h6m-5 0v6L4.5 18.5A1.7 1.7 0 006 21h12a1.7 1.7 0 001.5-2.5L14 9V3',
  briefcase: 'M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2M2 13h20'
}
const I = ({ n, className = 'h-4 w-4' }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d={P[n]} /></svg>
)

const TONE = {
  blue: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  red: 'bg-red-50 text-red-700 ring-red-600/20',
  gray: 'bg-slate-100 text-slate-600 ring-slate-500/20'
}
const Pill = ({ tone = 'gray', children }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[tone]}`}>{children}</span>
)

// Customer-facing names for the statuses each kind of request goes through
const QUOTE_STATUS = { pending: ['Received', 'blue'], in_progress: ['Getting prices', 'amber'], quoted: ['Quote ready', 'violet'], completed: ['Completed', 'green'], rejected: ['Closed', 'gray'] }
const SAMPLE_STATUS = { new: ['Received', 'blue'], in_review: ['In review', 'amber'], approved: ['Approved', 'violet'], dispatched: ['On the way', 'violet'], delivered: ['Delivered', 'green'], completed: ['Completed', 'green'], rejected: ['Not possible', 'red'], cancelled: ['Cancelled', 'gray'] }
const SERVICE_STATUS = { New: ['Received', 'blue'], Contacted: ['We contacted you', 'amber'], Qualified: ['Being planned', 'violet'], 'In Progress': ['In progress', 'violet'], Completed: ['Completed', 'green'], Lost: ['Closed', 'gray'] }
const TICKET_STATUS = { Pending: ['Received', 'blue'], 'In Review': ['Investigating', 'amber'], Resolved: ['Resolved', 'green'], Closed: ['Closed', 'gray'] }
const REVIEW_STATUS = { pending: ['Under review', 'amber'], approved: ['Published', 'green'], rejected: ['Not published', 'gray'] }
const ISSUE_TYPE = { wrong_item: 'Wrong item', missing_items: 'Missing items', damaged: 'Damaged', quantity: 'Wrong quantity', quality: 'Quality issue', other: 'Other' }
const CUR = { INR: '₹', USD: '$', CNY: '¥' }

const isOpenOrder = (o) => o.status !== 'Delivered'
const fullName = (u) => [u?.firstName, u?.middleName, u?.lastName].filter(Boolean).join(' ')
const ago = (d) => {
  if (!d) return ''
  const s = (Date.now() - new Date(d).getTime()) / 1000
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`
  return formatDate(d)
}
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }

const Card = ({ title, icon, action, children, className = '', pad = true }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
    {title && (
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
        {icon && <span className="text-[#F41703]"><I n={icon} /></span>}
        <h2 className="flex-1 text-sm font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
    )}
    <div className={pad ? 'p-5' : ''}>{children}</div>
  </section>
)

const Empty = ({ icon, title, text, children }) => (
  <div className="flex flex-col items-center px-6 py-12 text-center">
    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-[#F41703]"><I n={icon} className="h-6 w-6" /></span>
    <p className="mt-3 font-medium text-slate-800">{title}</p>
    {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
    {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
  </div>
)

const Btn = ({ variant = 'primary', icon, children, className = '', as: As = 'button', ...rest }) => {
  const v = {
    primary: `${BRAND} text-white shadow-md shadow-orange-500/20 hover:shadow-lg hover:shadow-orange-500/30`,
    secondary: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
    ghost: 'text-slate-600 hover:bg-slate-100'
  }
  return (
    <As {...(As === 'button' ? { type: 'button' } : {})} className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${v[variant]} ${className}`} {...rest}>
      {icon && <I n={icon} />}{children}
    </As>
  )
}

const Segments = ({ value, onChange, options }) => (
  <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
    {options.map((o) => (
      <button key={o.v} type="button" onClick={() => onChange(o.v)}
        className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${value === o.v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
        {o.l}{o.c != null && <span className="rounded-full bg-slate-200/80 px-1.5 text-[11px] tabular-nums text-slate-600">{o.c}</span>}
      </button>
    ))}
  </div>
)

const OrderProgress = ({ status }) => {
  const idx = orderStageIndex(status)
  const stage = ORDER_STAGES[idx]
  return (
    <div>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${stage.pill}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${stage.dot}`} />{status}
      </span>
      <div className="mt-2 flex gap-0.5" aria-hidden="true">
        {ORDER_STAGES.map((s, i) => <span key={s.key} className={`h-1 flex-1 rounded-full ${i <= idx ? stage.bar : 'bg-slate-200'}`} />)}
      </div>
    </div>
  )
}

/* ---------- order details panel ---------- */
const OrderDrawer = ({ order, user, reviewed, onClose, onReview }) => {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])
  const idx = orderStageIndex(order.status)
  const items = order.items || []
  const delivered = order.status === 'Delivered'
  const addr = order.shippingAddress && typeof order.shippingAddress === 'object'
    ? [order.shippingAddress.address || order.shippingAddress.street, order.shippingAddress.city, order.shippingAddress.state, order.shippingAddress.country, order.shippingAddress.pincode || order.shippingAddress.zipCode].filter(Boolean).join(', ')
    : order.shippingAddress

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={`Order ${order.orderNumber}`}>
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="dash-drawer absolute inset-y-0 right-0 flex w-full max-w-xl flex-col bg-slate-50 shadow-2xl">
        <div className="flex items-start gap-3 border-b border-slate-200 bg-white px-6 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-500">Order</p>
            <h2 className="font-mono text-lg font-bold text-slate-900">{order.orderNumber}</h2>
            <p className="text-xs text-slate-500">Placed {formatDate(order.createdAt)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><I n="close" className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <Card title="Progress" icon="clock">
            <ol className="space-y-0">
              {ORDER_STAGES.map((s, i) => {
                const done = i < idx || delivered
                const current = i === idx && !delivered
                return (
                  <li key={s.key} className="relative flex gap-3 pb-3 last:pb-0">
                    {i < ORDER_STAGES.length - 1 && <span className={`absolute left-[9px] top-5 h-full w-0.5 ${i < idx ? 'bg-emerald-400' : 'bg-slate-200'}`} />}
                    <span className={`relative z-10 mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full ${done || (delivered && i === idx) ? 'bg-emerald-500 text-white' : current ? `${BRAND} text-white ring-4 ring-orange-100` : 'border-2 border-slate-200 bg-white'}`}>
                      {(done || (delivered && i === idx)) && <I n="check" className="h-3 w-3" />}
                    </span>
                    <span className={`text-sm ${current ? 'font-semibold text-slate-900' : done ? 'text-slate-700' : 'text-slate-400'}`}>
                      {s.key}{current && <span className="ml-2 rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#F41703]">Now</span>}
                    </span>
                  </li>
                )
              })}
            </ol>
          </Card>

          <Card title={`Items (${items.length})`} icon="bag" pad={false}>
            <ul className="divide-y divide-slate-100">
              {items.map((it, i) => (
                <li key={i} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><I n="bag" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-800">{it.productId?.productName || it.productName || 'Product'}</p>
                    <p className="text-xs text-slate-500">{it.quantity} × {formatMoney(it.price)}</p>
                  </div>
                  <p className="font-semibold tabular-nums text-slate-900">{formatMoney((it.price || 0) * (it.quantity || 0))}</p>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-sm">
              <span className="text-slate-500">Total · {order.totalQuantity} units</span>
              <span className="text-base font-bold tabular-nums text-slate-900">{formatMoney(order.totalAmount)}</span>
            </div>
          </Card>

          {(order.shipperInfo?.name || addr) && (
            <Card title="Delivery details" icon="ship">
              <dl className="space-y-2 text-sm">
                {order.shipperInfo?.name && <div className="flex justify-between gap-4"><dt className="text-slate-500">Buyer</dt><dd className="text-right font-medium text-slate-800">{order.shipperInfo.name}{order.shipperInfo.contactNo && <span className="block text-xs font-normal text-slate-500">{order.shipperInfo.contactNo}</span>}</dd></div>}
                {addr && <div className="flex justify-between gap-4"><dt className="text-slate-500">Ship to</dt><dd className="text-right text-slate-800">{addr}</dd></div>}
              </dl>
            </Card>
          )}

          <Card title="Need something?" icon="lifebuoy">
            <div className="flex flex-wrap items-center gap-2">
              {delivered && (reviewed
                ? <Pill tone="green">You reviewed this order</Pill>
                : <Btn icon="star" onClick={() => onReview(order)}>Write a review</Btn>)}
              <ReportIssue order={order} user={user} />
              <Btn as="a" variant="secondary" icon="chat" href={`${WHATSAPP}?text=${encodeURIComponent(`Hi, I have a question about order ${order.orderNumber}`)}`} target="_blank" rel="noreferrer">Ask on WhatsApp</Btn>
            </div>
          </Card>
        </div>
      </aside>
    </div>
  )
}

/* ---------- sections ---------- */
const OrdersSection = ({ orders, reviewedIds, onOpen, error, onRetry }) => {
  const [q, setQ] = useState('')
  const [f, setF] = useState('all')
  const list = orders.filter((o) => (f === 'open' ? isOpenOrder(o) : f === 'delivered' ? !isOpenOrder(o) : f === 'review' ? !isOpenOrder(o) && !reviewedIds.has(String(o._id)) : true))
    .filter((o) => !q || [o.orderNumber, o.status, o.shipperInfo?.name, ...(o.items || []).map((i) => i.productId?.productName)].join(' ').toLowerCase().includes(q.toLowerCase()))
  const toReview = orders.filter((o) => !isOpenOrder(o) && !reviewedIds.has(String(o._id))).length
  return (
    <Card pad={false}>
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
        <Segments value={f} onChange={setF} options={[
          { v: 'all', l: 'All', c: orders.length },
          { v: 'open', l: 'In progress', c: orders.filter(isOpenOrder).length },
          { v: 'delivered', l: 'Delivered', c: orders.filter((o) => !isOpenOrder(o)).length },
          ...(toReview ? [{ v: 'review', l: 'To review', c: toReview }] : [])
        ]} />
        <div className="relative sm:ml-auto sm:w-64">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><I n="search" /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search order or product" className={`${FIELD} pl-9`} aria-label="Search orders" />
        </div>
      </div>
      {error ? (
        <div className="m-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <I n="alert" className="mt-0.5 h-5 w-5 flex-shrink-0" />
          <div className="flex-1"><p className="font-medium">We couldn't load your orders</p><p>{error}</p></div>
          <button type="button" onClick={onRetry} className="font-semibold underline">Retry</button>
        </div>
      ) : !orders.length ? (
        <Empty icon="bag" title="No orders yet" text="Orders placed with our team appear here with live status, from agreement to delivery.">
          <Btn as={Link} to="/services" icon="sparkle">Explore our services</Btn>
        </Empty>
      ) : !list.length ? (
        <Empty icon="search" title="No orders match" text="Try another filter or search term." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {list.map((o) => {
            const items = o.items || []
            return (
              <li key={o._id}>
                <button type="button" onClick={() => onOpen(o)} data-order={o.orderNumber} className="grid w-full grid-cols-1 gap-3 px-5 py-4 text-left transition hover:bg-orange-50/40 sm:grid-cols-12 sm:items-center">
                  <div className="sm:col-span-4">
                    <p className="font-mono text-sm font-semibold text-slate-900">{o.orderNumber}</p>
                    <p className="truncate text-xs text-slate-500">{items.slice(0, 2).map((i) => i.productId?.productName || 'Product').join(', ')}{items.length > 2 ? ` +${items.length - 2} more` : ''}</p>
                  </div>
                  <div className="sm:col-span-4"><OrderProgress status={o.status} /></div>
                  <div className="flex items-center justify-between gap-3 sm:col-span-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="text-sm font-semibold tabular-nums text-slate-900">{formatMoney(o.totalAmount)}</p>
                      <p className="text-xs text-slate-500">{o.totalQuantity} units · {formatDate(o.createdAt)}</p>
                    </div>
                    {!isOpenOrder(o) && !reviewedIds.has(String(o._id)) && <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-700">Review</span>}
                    <span className="text-slate-300"><I n="arrow" /></span>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

const RequestRow = ({ icon, title, sub, status, map, at, extra }) => {
  const [label, tone] = map[status] || [status || '—', 'gray']
  return (
    <li className="flex items-start gap-3 px-5 py-4">
      <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-orange-50 text-[#F41703]"><I n={icon} /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
        {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
        {extra}
      </div>
      <div className="flex flex-col items-end gap-1">
        <Pill tone={tone}>{label}</Pill>
        <span className="text-[11px] text-slate-400">{ago(at)}</span>
      </div>
    </li>
  )
}

const RequestsSection = ({ activity, tab, setTab }) => {
  const { quotations = [], samples = [], services = [] } = activity || {}
  return (
    <Card pad={false}>
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
        <Segments value={tab} onChange={setTab} options={[
          { v: 'quotes', l: 'Product quotes', c: quotations.length },
          { v: 'samples', l: 'Samples', c: samples.length },
          { v: 'services', l: 'Services', c: services.length }
        ]} />
        <Btn as={Link} to={tab === 'services' ? '/services' : '/'} variant="secondary" icon="sparkle" className="sm:ml-auto">{tab === 'services' ? 'Request a service' : 'Browse products'}</Btn>
      </div>
      {!activity ? <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />)}</div> : (
        <>
          {tab === 'quotes' && (quotations.length ? (
            <ul className="divide-y divide-slate-100">
              {quotations.map((q) => (
                <RequestRow key={q._id} icon="bag" title={q.productName} status={q.status} map={QUOTE_STATUS} at={q.createdAt}
                  sub={[q.quantity && `Qty ${Number(q.quantity).toLocaleString()}`, q.message].filter(Boolean).join(' · ')}
                  extra={q.quotedPrice != null && <p className="mt-1 text-sm font-semibold text-violet-700">Quoted price: {CUR[q.quotedCurrency] || '₹'}{Number(q.quotedPrice).toLocaleString()}<span className="font-normal text-slate-500"> per unit — our team will contact you</span></p>} />
              ))}
            </ul>
          ) : <Empty icon="bag" title="No quote requests" text="Ask for a price on any product page and track the quote here." />)}
          {tab === 'samples' && (samples.length ? (
            <ul className="divide-y divide-slate-100">
              {samples.map((s) => (
                <RequestRow key={s._id} icon="flask" title={s.productName} status={s.status} map={SAMPLE_STATUS} at={s.createdAt}
                  sub={`${s.requestNumber || 'Sample'} · ${s.sampleQuantity} pcs`}
                  extra={s.shipment?.trackingNumber && <p className="mt-1 text-xs text-slate-600">{s.shipment.courier} · <span className="font-mono">{s.shipment.trackingNumber}</span>{s.shipment.trackingUrl && <> · <a href={s.shipment.trackingUrl} target="_blank" rel="noreferrer" className="font-semibold text-[#F41703] hover:underline">Track</a></>}</p>} />
              ))}
            </ul>
          ) : <Empty icon="flask" title="No sample requests" text="Request a sample from a product page to check quality before ordering." />)}
          {tab === 'services' && (services.length ? (
            <ul className="divide-y divide-slate-100">
              {services.map((s) => (
                <RequestRow key={s._id} icon="briefcase" title={s.productCategory} status={s.status} map={SERVICE_STATUS} at={s.createdAt}
                  sub={[(s.selectedServices || []).join(', '), s.quantity && `Qty ${s.quantity}`, s.destinationCountry && `to ${s.destinationCountry}`].filter(Boolean).join(' · ')} />
              ))}
            </ul>
          ) : <Empty icon="briefcase" title="No service requests" text="Need sourcing, inspection or logistics help? Send a request from our Services page."><Btn as={Link} to="/services" icon="sparkle">Request a service</Btn></Empty>)}
        </>
      )}
    </Card>
  )
}

const SupportSection = ({ activity, onGoOrders }) => {
  const issues = activity?.issues || []
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: 'chat', t: 'WhatsApp', s: 'Fastest reply', href: WHATSAPP, ext: true },
          { icon: 'phone', t: 'Call us', s: '+91 93555 44553', href: 'tel:+919355544553' },
          { icon: 'doc', t: 'Contact form', s: 'We reply within a day', to: '/contact' }
        ].map((c) => {
          const inner = (
            <>
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-white ${BRAND}`}><I n={c.icon} className="h-5 w-5" /></span>
              <div><p className="text-sm font-semibold text-slate-900">{c.t}</p><p className="text-xs text-slate-500">{c.s}</p></div>
            </>
          )
          const cls = 'flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md'
          return c.to ? <Link key={c.t} to={c.to} className={cls}>{inner}</Link> : <a key={c.t} href={c.href} target={c.ext ? '_blank' : undefined} rel={c.ext ? 'noreferrer' : undefined} className={cls}>{inner}</a>
        })}
      </div>
      <Card title="My tickets" icon="lifebuoy" pad={false} action={<button type="button" onClick={onGoOrders} className="text-xs font-semibold text-[#F41703] hover:underline">Report a problem with an order</button>}>
        {!activity ? <div className="p-5"><div className="h-12 animate-pulse rounded-lg bg-slate-100" /></div> : issues.length ? (
          <ul className="divide-y divide-slate-100">
            {issues.map((t) => (
              <RequestRow key={t._id} icon="lifebuoy" title={`${t.ticketNumber} · ${ISSUE_TYPE[t.type] || 'Issue'}`} status={t.status} map={TICKET_STATUS} at={t.createdAt}
                sub={`Order ${t.orderNumber} · You asked for: ${t.resolution}`}
                extra={<p className="mt-1 line-clamp-2 text-xs text-slate-600">{t.description}</p>} />
            ))}
          </ul>
        ) : <Empty icon="lifebuoy" title="No tickets" text="If something is wrong with a delivered order, open it and choose Report. Your ticket and its progress will show here." />}
      </Card>
    </div>
  )
}

const Stars = ({ n }) => (
  <span className="inline-flex gap-0.5" aria-label={`${n} of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => <svg key={i} viewBox="0 0 20 20" className={`h-4 w-4 ${i <= n ? 'text-amber-400' : 'text-slate-200'}`} fill="currentColor"><path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.07 3.29a1 1 0 00.95.69h3.46c.97 0 1.37 1.24.59 1.81l-2.8 2.03a1 1 0 00-.36 1.12l1.07 3.29c.3.92-.76 1.69-1.54 1.12l-2.8-2.03a1 1 0 00-1.18 0l-2.8 2.03c-.78.57-1.84-.2-1.54-1.12l1.07-3.29a1 1 0 00-.36-1.12L2.98 8.72c-.78-.57-.38-1.81.59-1.81h3.46a1 1 0 00.95-.69l1.07-3.29z" /></svg>)}
  </span>
)

const ReviewsSection = ({ activity, toReview, onReview }) => {
  const reviews = activity?.reviews || []
  return (
    <div className="space-y-5">
      {toReview.length > 0 && (
        <Card title="Waiting for your review" icon="star" pad={false}>
          <ul className="divide-y divide-slate-100">
            {toReview.map((o) => (
              <li key={o._id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm font-semibold text-slate-900">{o.orderNumber}</p>
                  <p className="truncate text-xs text-slate-500">Delivered · {(o.items || []).map((i) => i.productId?.productName).filter(Boolean).join(', ')}</p>
                </div>
                <Btn icon="star" onClick={() => onReview(o)}>Review</Btn>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="My reviews" icon="star" pad={false}>
        {!activity ? <div className="p-5"><div className="h-12 animate-pulse rounded-lg bg-slate-100" /></div> : reviews.length ? (
          <ul className="divide-y divide-slate-100">
            {reviews.map((r) => {
              const [label, tone] = REVIEW_STATUS[r.status] || ['—', 'gray']
              return (
                <li key={r._id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Stars n={r.rating} />
                    <span className="text-sm font-semibold text-slate-900">{r.title}</span>
                    <span className="ml-auto"><Pill tone={tone}>{label}</Pill></span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{r.comment}</p>
                  <p className="mt-1 text-xs text-slate-400">Order {r.orderNumber} · {formatDate(r.createdAt)}</p>
                  {r.adminResponse && (
                    <div className="mt-2 rounded-xl border-l-4 border-[#F41703] bg-orange-50/60 px-3 py-2 text-sm text-slate-700">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#F41703]">Reply from our team</p>{r.adminResponse}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        ) : <Empty icon="star" title="No reviews yet" text="After an order is delivered, you can rate it here. Your feedback helps other buyers." />}
      </Card>
    </div>
  )
}

const GST_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/
const PROFILE_KEYS = ['firstName', 'middleName', 'lastName', 'companyName', 'phone', 'whatsapp', 'alternateMobile', 'address', 'city', 'state', 'country', 'pincode', 'gstNumber', 'panNumber']
const profileFrom = (u) => Object.fromEntries(PROFILE_KEYS.map((k) => [k, u?.[k] || (k === 'country' ? 'India' : '')]))
const profileMissing = (u) => ['phone', 'companyName', 'address', 'city'].filter((k) => !u?.[k])

const ProfileSection = ({ user, setUser }) => {
  const [form, setForm] = useState(() => profileFrom(user))
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [pwBusy, setPwBusy] = useState(false)
  const [pwMsg, setPwMsg] = useState(null)
  const set = (k) => (e) => { setMsg(null); setForm((f) => ({ ...f, [k]: e && e.target ? e.target.value : e })) }
  const dirty = JSON.stringify(form) !== JSON.stringify(profileFrom(user))
  const social = user?.authProvider && user.authProvider !== 'local'

  const save = async () => {
    if (!form.firstName.trim() || !form.lastName.trim()) return setMsg({ err: true, t: 'First and last name are required.' })
    for (const [k, l] of [['phone', 'Mobile number'], ['whatsapp', 'WhatsApp number'], ['alternateMobile', 'Alternate number']]) if (form[k] && !isValidPhone(form[k])) return setMsg({ err: true, t: `${l} doesn't look right.` })
    if (form.gstNumber && !GST_RE.test(form.gstNumber)) return setMsg({ err: true, t: 'GST number should be 15 characters, e.g. 07ABCDE1234F1Z5.' })
    if (form.panNumber && !PAN_RE.test(form.panNumber)) return setMsg({ err: true, t: 'PAN should be 10 characters, e.g. ABCDE1234F.' })
    setSaving(true)
    try {
      const r = await updateMyProfile(form)
      if (r.success) { setUser?.(r.user); setMsg({ t: 'Profile saved' }) } else setMsg({ err: true, t: r.message || 'Could not save' })
    } catch (e) { setMsg({ err: true, t: e?.response?.data?.message || 'Could not save your profile' }) } finally { setSaving(false) }
  }

  const changePw = async () => {
    setPwMsg(null)
    if (pw.newPassword.length < 8 || !/[A-Za-z]/.test(pw.newPassword) || !/\d/.test(pw.newPassword)) return setPwMsg({ err: true, t: 'Use at least 8 characters with a letter and a number.' })
    if (pw.newPassword !== pw.confirm) return setPwMsg({ err: true, t: "The new passwords don't match." })
    setPwBusy(true)
    try {
      const r = await changeMyPassword({ currentPassword: pw.currentPassword, newPassword: pw.newPassword })
      if (r.success) { setPw({ currentPassword: '', newPassword: '', confirm: '' }); setPwMsg({ t: 'Password updated' }) } else setPwMsg({ err: true, t: r.message })
    } catch (e) { setPwMsg({ err: true, t: e?.response?.data?.message || 'Could not change password' }) } finally { setPwBusy(false) }
  }

  const H = ({ children }) => <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">{children}</h3>
  const upper = (k) => (e) => set(k)(e.target.value.toUpperCase().replace(/\s/g, ''))

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card title="Profile" icon="user" className="lg:col-span-2">
        <div className="space-y-6">
          <div className="space-y-3">
            <H>Your name</H>
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label className={LBL}>First name *</label><input value={form.firstName} onChange={set('firstName')} className={FIELD} maxLength={60} /></div>
              <div><label className={LBL}>Middle name</label><input value={form.middleName} onChange={set('middleName')} className={FIELD} maxLength={60} /></div>
              <div><label className={LBL}>Last name *</label><input value={form.lastName} onChange={set('lastName')} className={FIELD} maxLength={60} /></div>
            </div>
          </div>
          <div className="space-y-3">
            <H>Contact</H>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className={LBL}>Email</label><input value={user?.email || ''} disabled className={FIELD} /><p className="mt-1 text-[11px] text-slate-400">Contact us to change your login email.</p></div>
              <div><label className={LBL}>Mobile number</label><PhoneInput value={form.phone} onChange={set('phone')} defaultCountry="in" ariaLabel="Mobile number" placeholder="Mobile number" /></div>
              <div>
                <div className="mb-1.5 flex items-center justify-between"><label className={`${LBL} !mb-0`}>WhatsApp</label>{form.phone && <button type="button" onClick={() => set('whatsapp')(form.phone)} className="text-[11px] font-semibold text-[#F41703] hover:underline">Same as mobile</button>}</div>
                <PhoneInput value={form.whatsapp} onChange={set('whatsapp')} defaultCountry="in" ariaLabel="WhatsApp number" placeholder="WhatsApp number" />
              </div>
              <div><label className={LBL}>Alternate number</label><PhoneInput value={form.alternateMobile} onChange={set('alternateMobile')} defaultCountry="in" ariaLabel="Alternate number" placeholder="Alternate number" /></div>
            </div>
          </div>
          <div className="space-y-3">
            <H>Company & address</H>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3"><label className={LBL}>Company name</label><input value={form.companyName} onChange={set('companyName')} className={FIELD} maxLength={120} /></div>
              <div className="sm:col-span-3"><label className={LBL}>Address</label><textarea rows={2} value={form.address} onChange={set('address')} className={`${FIELD} resize-y`} maxLength={500} placeholder="Building, street, area" /></div>
              <div><label className={LBL}>City</label><input value={form.city} onChange={set('city')} className={FIELD} /></div>
              <div><label className={LBL}>State</label><input value={form.state} onChange={set('state')} className={FIELD} /></div>
              <div><label className={LBL}>PIN code</label><input value={form.pincode} onChange={(e) => set('pincode')(e.target.value.replace(/[^\w -]/g, ''))} inputMode="numeric" className={FIELD} maxLength={10} /></div>
              <div><label className={LBL}>Country</label><input value={form.country} onChange={set('country')} className={FIELD} /></div>
              <div><label className={LBL}>GST number</label><input value={form.gstNumber} onChange={upper('gstNumber')} className={`${FIELD} font-mono`} maxLength={15} placeholder="07ABCDE1234F1Z5" /></div>
              <div><label className={LBL}>PAN</label><input value={form.panNumber} onChange={upper('panNumber')} className={`${FIELD} font-mono`} maxLength={10} placeholder="ABCDE1234F" /></div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
            {msg && <p role="status" className={`mr-auto text-sm font-medium ${msg.err ? 'text-red-600' : 'text-emerald-600'}`}>{msg.t}</p>}
            <Btn variant="secondary" onClick={() => { setForm(profileFrom(user)); setMsg(null) }} disabled={!dirty || saving}>Discard</Btn>
            <Btn icon="check" onClick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save profile'}</Btn>
          </div>
        </div>
      </Card>

      <div className="space-y-5">
        <Card title="Account" icon="lock">
          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Email</dt><dd className="truncate font-medium text-slate-800">{user?.email}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Status</dt><dd>{(user?.approvalStatus || 'approved') === 'approved' ? <Pill tone="green">Approved</Pill> : user?.approvalStatus === 'pending' ? <Pill tone="amber">Waiting for approval</Pill> : <Pill tone="red">Not approved</Pill>}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Signed in with</dt><dd className="font-medium capitalize text-slate-800">{social ? user.authProvider : 'Email & password'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Member since</dt><dd className="font-medium text-slate-800">{formatDate(user?.createdAt)}</dd></div>
          </dl>
        </Card>
        <Card title={social ? 'Set a password' : 'Change password'} icon="lock">
          <div className="space-y-3">
            {social && <p className="text-xs text-slate-500">You sign in with {user.authProvider}. Set a password to also sign in with your email. Leave “Current password” empty if you never set one.</p>}
            <div><label className={LBL}>Current password</label><input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} className={FIELD} /></div>
            <div><label className={LBL}>New password</label><input type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} className={FIELD} /><p className="mt-1 text-[11px] text-slate-400">At least 8 characters, with a letter and a number.</p></div>
            <div><label className={LBL}>Confirm new password</label><input type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} className={FIELD} /></div>
            {pwMsg && <p role="status" className={`text-sm font-medium ${pwMsg.err ? 'text-red-600' : 'text-emerald-600'}`}>{pwMsg.t}</p>}
            <Btn className="w-full" onClick={changePw} disabled={pwBusy || !pw.newPassword}>{pwBusy ? 'Updating…' : 'Update password'}</Btn>
          </div>
        </Card>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const NAV = [
  { key: 'overview', label: 'Overview', icon: 'home' },
  { key: 'orders', label: 'Orders', icon: 'bag' },
  { key: 'shipments', label: 'Shipments', icon: 'ship' },
  { key: 'requests', label: 'Requests', icon: 'doc' },
  { key: 'support', label: 'Support', icon: 'lifebuoy' },
  { key: 'reviews', label: 'Reviews', icon: 'star' },
  { key: 'profile', label: 'Profile', icon: 'user' }
]

const Dashboard = () => {
  const { user, setUser, loading: authLoading } = useAuth()
  const { openSignup } = useContext(AppContext) || {}
  const [params, setParams] = useSearchParams()
  const section = NAV.some((n) => n.key === params.get('tab')) ? params.get('tab') : 'overview'
  const go = (key) => { setParams(key === 'overview' ? {} : { tab: key }); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const [orders, setOrders] = useState([])
  const [containers, setContainers] = useState([])
  const [activity, setActivity] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [openOrder, setOpenOrder] = useState(null)
  const [reviewOrder, setReviewOrder] = useState(null)
  const [reqTab, setReqTab] = useState('quotes')
  const [shipFilter, setShipFilter] = useState('active')
  const [refreshing, setRefreshing] = useState(false)

  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      const [ordersResult, containersResult, act] = await Promise.all([
        getUserOrders(),
        getUserContainers(),
        getMyActivity().catch(() => null)
      ])
      if (ordersResult.success) { setOrders(ordersResult.orders || []); setError('') } else if (!silent) setError(ordersResult.message || 'Failed to fetch orders')
      if (containersResult.success) setContainers(containersResult.containers || [])
      if (act?.success) setActivity(act)
      else if (!silent) setActivity((a) => a || { quotations: [], samples: [], services: [], issues: [], reviews: [], unavailable: true })
    } catch (err) {
      if (!silent) setError(err.message || 'Failed to fetch data')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!user) return
    fetchData()
    const id = setInterval(() => fetchData(true), REFRESH_MS)
    return () => clearInterval(id)
  }, [user, fetchData])

  const refresh = async () => { setRefreshing(true); await fetchData(true); setRefreshing(false) }

  const reviewedIds = useMemo(() => new Set((activity?.reviews || []).map((r) => String(r.orderId?._id || r.orderId))), [activity])
  const stats = useMemo(() => {
    const delivered = containers.filter((c) => c.currentStatus === 'Completed').length
    const counts = ORDER_STAGES.map((s, i) => orders.filter((o) => orderStageIndex(o.status) === i).length)
    const a = activity || {}
    const openReq = (a.quotations || []).filter((q) => ['pending', 'in_progress', 'quoted'].includes(q.status)).length
      + (a.samples || []).filter((s) => !['delivered', 'completed', 'rejected', 'cancelled'].includes(s.status)).length
      + (a.services || []).filter((s) => !['Completed', 'Lost'].includes(s.status)).length
    return {
      delivered,
      active: containers.length - delivered,
      openOrders: orders.filter(isOpenOrder).length,
      totalValue: orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0),
      counts,
      openReq,
      openTickets: (a.issues || []).filter((t) => ['Pending', 'In Review'].includes(t.status)).length
    }
  }, [orders, containers, activity])
  const toReview = useMemo(() => orders.filter((o) => !isOpenOrder(o) && !reviewedIds.has(String(o._id))), [orders, reviewedIds])
  const quotesReady = (activity?.quotations || []).filter((q) => q.status === 'quoted')
  const missing = profileMissing(user)
  const sortedContainers = useMemo(() => [...containers].sort((a, b) => Number(a.currentStatus === 'Completed') - Number(b.currentStatus === 'Completed')), [containers])

  const counts = { orders: stats.openOrders || null, shipments: stats.active || null, requests: stats.openReq || null, support: stats.openTickets || null, reviews: toReview.length || null }

  if (!authLoading && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 pt-20">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-white ${BRAND}`}><I n="lock" className="h-7 w-7" /></span>
          <h1 className="mt-4 text-xl font-semibold text-slate-900">Sign in to see your dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Track orders and shipments, follow your quote and sample requests, and manage your profile.</p>
          <Btn className="mt-5 w-full" onClick={() => openSignup?.()}>Sign in or create account</Btn>
        </div>
      </div>
    )
  }

  if (loading || authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 pt-24">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-[240px_1fr] lg:px-8">
          <div className="hidden h-96 animate-pulse rounded-2xl bg-white shadow-sm lg:block" />
          <div className="space-y-5">
            <div className="h-28 animate-pulse rounded-2xl bg-white shadow-sm" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-white shadow-sm" />)}</div>
            <div className="h-64 animate-pulse rounded-2xl bg-white shadow-sm" />
          </div>
        </div>
      </div>
    )
  }

  const approval = user?.approvalStatus || 'approved'
  const kpis = [
    { label: 'Orders in progress', value: stats.openOrders, note: `${orders.length} orders · ${formatMoney(stats.totalValue)}`, icon: 'bag', to: 'orders', tone: 'bg-orange-50 text-[#F41703]' },
    { label: 'Shipments on the way', value: stats.active, note: `${stats.delivered} delivered`, icon: 'ship', to: 'shipments', tone: 'bg-sky-50 text-sky-600' },
    { label: 'Open requests', value: stats.openReq, note: quotesReady.length ? `${quotesReady.length} quote${quotesReady.length > 1 ? 's' : ''} ready` : 'Quotes, samples, services', icon: 'doc', to: 'requests', tone: 'bg-violet-50 text-violet-600' },
    { label: 'Open tickets', value: stats.openTickets, note: stats.openTickets ? 'We are on it' : 'No problems reported', icon: 'lifebuoy', to: 'support', tone: 'bg-emerald-50 text-emerald-600' }
  ]
  const todo = [
    ...quotesReady.slice(0, 2).map((q) => ({ key: 'q' + q._id, icon: 'bag', tone: 'text-violet-600 bg-violet-50', t: `Quote ready for ${q.productName}`, s: `${CUR[q.quotedCurrency] || '₹'}${Number(q.quotedPrice).toLocaleString()} per unit`, cta: 'View', onClick: () => { setReqTab('quotes'); go('requests') } })),
    ...toReview.slice(0, 2).map((o) => ({ key: 'r' + o._id, icon: 'star', tone: 'text-amber-600 bg-amber-50', t: `Rate order ${o.orderNumber}`, s: 'Delivered — tell us how it went', cta: 'Review', onClick: () => setReviewOrder(o) })),
    ...(missing.length ? [{ key: 'profile', icon: 'user', tone: 'text-sky-600 bg-sky-50', t: 'Complete your profile', s: `Add your ${missing.map((m) => ({ phone: 'phone', companyName: 'company', address: 'address', city: 'city' }[m])).join(', ')} so we can serve you faster`, cta: 'Update', onClick: () => go('profile') }] : [])
  ]
  const shownContainers = sortedContainers.filter((c) => (shipFilter === 'active' ? c.currentStatus !== 'Completed' : shipFilter === 'delivered' ? c.currentStatus === 'Completed' : true))

  const title = NAV.find((n) => n.key === section)?.label

  return (
    <div className="min-h-screen bg-slate-50 pb-12 pt-20">
      <style>{styles}{`.dash-drawer{animation:dashIn .28s ease-out}@keyframes dashIn{from{transform:translateX(100%)}to{transform:none}}`}</style>
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-6 px-4 pt-6 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:px-8">
        {/* Side navigation */}
        <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <div className="hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:block">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <span className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${BRAND}`}>{((user?.firstName?.[0] || '') + (user?.lastName?.[0] || '')).toUpperCase() || 'U'}</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{fullName(user) || 'Customer'}</p>
                <p className="truncate text-xs text-slate-500">{user?.companyName || user?.email}</p>
              </div>
            </div>
            <nav className="mt-3 space-y-0.5" aria-label="Dashboard">
              {NAV.map((n) => (
                <button key={n.key} type="button" onClick={() => go(n.key)} aria-current={section === n.key ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${section === n.key ? 'bg-orange-50 text-[#F41703]' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
                  <I n={n.icon} />{n.label}
                  {counts[n.key] && <span className={`ml-auto rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${section === n.key ? 'bg-[#F41703] text-white' : 'bg-slate-100 text-slate-600'}`}>{counts[n.key]}</span>}
                </button>
              ))}
            </nav>
          </div>
          <div className="mt-4 hidden rounded-2xl bg-slate-900 p-4 text-white lg:block">
            <p className="text-sm font-semibold">Need help?</p>
            <p className="mt-1 text-xs text-slate-400">Our team replies fastest on WhatsApp.</p>
            <a href={WHATSAPP} target="_blank" rel="noreferrer" className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold transition hover:bg-white/20"><I n="chat" />Chat with us</a>
          </div>
          {/* Mobile tabs */}
          <div className="-mx-4 overflow-x-auto px-4 lg:hidden">
            <div className="flex gap-1.5 pb-1">
              {NAV.map((n) => (
                <button key={n.key} type="button" onClick={() => go(n.key)}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition ${section === n.key ? 'bg-[#F41703] text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>
                  <I n={n.icon} />{n.label}{counts[n.key] && <span className="text-[11px] opacity-80">{counts[n.key]}</span>}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <main className="min-w-0 space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm text-slate-500">{section === 'overview' ? new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : 'My account'}</p>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{section === 'overview' ? `${greeting()}, ${user?.firstName || 'there'}` : title}</h1>
            </div>
            <Btn variant="secondary" icon="refresh" onClick={refresh} disabled={refreshing}>{refreshing ? 'Refreshing…' : 'Refresh'}</Btn>
          </div>

          {approval !== 'approved' && (
            <div className={`flex items-start gap-3 rounded-2xl border p-4 ${approval === 'pending' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-red-200 bg-red-50 text-red-800'}`}>
              <I n="alert" className="mt-0.5 h-5 w-5 flex-shrink-0" />
              <div className="flex-1 text-sm">
                <p className="font-semibold">{approval === 'pending' ? 'Your account is waiting for approval' : 'Your account was not approved'}</p>
                <p className="mt-0.5">{approval === 'pending' ? 'You can look around, but quote, sample and service requests open once our team approves your account — usually within one working day.' : 'Please contact us if you think this is a mistake.'}</p>
              </div>
              <a href={WHATSAPP} target="_blank" rel="noreferrer" className="whitespace-nowrap text-sm font-semibold underline">Contact us</a>
            </div>
          )}

          {section === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {kpis.map((k) => (
                  <button key={k.label} type="button" onClick={() => go(k.to)} className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{k.label}</p>
                      <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${k.tone}`}><I n={k.icon} className="h-[18px] w-[18px]" /></span>
                    </div>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 sm:text-3xl">{k.value}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{k.note}</p>
                  </button>
                ))}
              </div>

              {todo.length > 0 && (
                <Card title="Needs your attention" icon="sparkle" pad={false}>
                  <ul className="divide-y divide-slate-100">
                    {todo.map((t) => (
                      <li key={t.key} className="flex items-center gap-3 px-5 py-3">
                        <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg ${t.tone}`}><I n={t.icon} /></span>
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{t.t}</p><p className="truncate text-xs text-slate-500">{t.s}</p></div>
                        <Btn variant="secondary" onClick={t.onClick}>{t.cta}</Btn>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              <div className="grid gap-5 xl:grid-cols-5">
                <Card title="Recent orders" icon="bag" pad={false} className="xl:col-span-3" action={orders.length > 0 && <button type="button" onClick={() => go('orders')} className="text-xs font-semibold text-[#F41703] hover:underline">View all</button>}>
                  {orders.length ? (
                    <>
                      <div className="px-5 pt-4">
                        <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100">
                          {ORDER_STAGES.map((s, i) => stats.counts[i] > 0 ? <div key={s.key} className={s.bar} style={{ flexGrow: stats.counts[i], flexBasis: 0 }} title={`${s.short}: ${stats.counts[i]}`} /> : null)}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                          {ORDER_STAGES.map((s, i) => stats.counts[i] > 0 ? <span key={s.key} className="flex items-center gap-1.5 text-xs text-slate-600"><span className={`h-2 w-2 rounded-full ${s.dot}`} />{s.short} <b className="text-slate-900">{stats.counts[i]}</b></span> : null)}
                        </div>
                      </div>
                      <ul className="mt-2 divide-y divide-slate-100">
                        {orders.slice(0, 4).map((o) => (
                          <li key={o._id}>
                            <button type="button" onClick={() => setOpenOrder(o)} className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-orange-50/40">
                              <div className="min-w-0 flex-1">
                                <p className="font-mono text-sm font-semibold text-slate-900">{o.orderNumber}</p>
                                <p className="truncate text-xs text-slate-500">{(o.items || []).map((i) => i.productId?.productName).filter(Boolean).join(', ') || `${o.totalQuantity} units`}</p>
                              </div>
                              <div className="w-36 flex-shrink-0 sm:w-44"><OrderProgress status={o.status} /></div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : <Empty icon="bag" title="No orders yet" text="When our team places an order for you, you'll follow every step here." />}
                </Card>

                <div className="space-y-5 xl:col-span-2">
                  <Card title="Quick actions" icon="sparkle">
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { t: 'Request a service', icon: 'briefcase', to: '/services' },
                        { t: 'Browse products', icon: 'bag', to: '/' },
                        { t: 'Track shipments', icon: 'ship', onClick: () => go('shipments') },
                        { t: 'Get support', icon: 'lifebuoy', onClick: () => go('support') }
                      ].map((a) => {
                        const cls = 'flex flex-col items-start gap-2 rounded-xl border border-slate-200 p-3 text-sm font-medium text-slate-700 transition hover:border-orange-200 hover:bg-orange-50/50 hover:text-[#F41703]'
                        const inner = <><I n={a.icon} className="h-5 w-5" />{a.t}</>
                        return a.to ? <Link key={a.t} to={a.to} className={cls}>{inner}</Link> : <button key={a.t} type="button" onClick={a.onClick} className={cls}>{inner}</button>
                      })}
                    </div>
                  </Card>
                  <Card title="Latest requests" icon="doc" pad={false} action={<button type="button" onClick={() => go('requests')} className="text-xs font-semibold text-[#F41703] hover:underline">View all</button>}>
                    {(() => {
                      const a = activity || {}
                      const latest = [
                        ...(a.quotations || []).map((q) => ({ k: 'q' + q._id, icon: 'bag', t: q.productName, s: 'Product quote', st: QUOTE_STATUS[q.status], at: q.createdAt })),
                        ...(a.samples || []).map((s) => ({ k: 's' + s._id, icon: 'flask', t: s.productName, s: 'Sample', st: SAMPLE_STATUS[s.status], at: s.createdAt })),
                        ...(a.services || []).map((s) => ({ k: 'v' + s._id, icon: 'briefcase', t: s.productCategory, s: 'Service', st: SERVICE_STATUS[s.status], at: s.createdAt }))
                      ].sort((x, y) => new Date(y.at) - new Date(x.at)).slice(0, 4)
                      return latest.length ? (
                        <ul className="divide-y divide-slate-100">
                          {latest.map((x) => (
                            <li key={x.k} className="flex items-center gap-3 px-5 py-3">
                              <span className="text-slate-400"><I n={x.icon} /></span>
                              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800">{x.t}</p><p className="text-xs text-slate-500">{x.s} · {ago(x.at)}</p></div>
                              {x.st && <Pill tone={x.st[1]}>{x.st[0]}</Pill>}
                            </li>
                          ))}
                        </ul>
                      ) : <p className="px-5 py-6 text-center text-sm text-slate-500">No requests yet.</p>
                    })()}
                  </Card>
                </div>
              </div>

              {sortedContainers.some((c) => c.currentStatus !== 'Completed') && (
                <section>
                  <div className="mb-3 flex items-end justify-between">
                    <h2 className="text-lg font-semibold text-slate-900">On the way to you</h2>
                    <button type="button" onClick={() => go('shipments')} className="text-sm font-semibold text-[#F41703] hover:underline">All shipments</button>
                  </div>
                  <div className="space-y-4">{sortedContainers.filter((c) => c.currentStatus !== 'Completed').slice(0, 2).map((c) => <ShipmentCard key={c._id} container={c} />)}</div>
                </section>
              )}
            </>
          )}

          {section === 'orders' && <OrdersSection orders={orders} reviewedIds={reviewedIds} onOpen={setOpenOrder} error={error} onRetry={() => fetchData()} />}

          {section === 'shipments' && (
            <>
              <Segments value={shipFilter} onChange={setShipFilter} options={[
                { v: 'active', l: 'On the way', c: stats.active },
                { v: 'delivered', l: 'Delivered', c: stats.delivered },
                { v: 'all', l: 'All', c: containers.length }
              ]} />
              {shownContainers.length ? (
                <div className="space-y-4">{shownContainers.map((c) => <ShipmentCard key={c._id} container={c} />)}</div>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white">
                  <Empty icon="ship" title={containers.length ? 'Nothing here' : 'No shipments yet'} text={containers.length ? 'Try another filter.' : 'Once your goods are loaded into a container, you can follow it here — from loading to your door.'} />
                </div>
              )}
            </>
          )}

          {section === 'requests' && <RequestsSection activity={activity} tab={reqTab} setTab={setReqTab} />}
          {section === 'support' && <SupportSection activity={activity} onGoOrders={() => go('orders')} />}
          {section === 'reviews' && <ReviewsSection activity={activity} toReview={toReview} onReview={setReviewOrder} />}
          {section === 'profile' && <ProfileSection key={user?._id} user={user} setUser={setUser} />}

          {activity?.unavailable && ['requests', 'support', 'reviews'].includes(section) && (
            <p className="text-center text-xs text-slate-400">Some history isn't available right now. Please check back shortly.</p>
          )}
        </main>
      </div>

      {openOrder && (
        <OrderDrawer order={openOrder} user={user} reviewed={reviewedIds.has(String(openOrder._id))} onClose={() => setOpenOrder(null)}
          onReview={(o) => { setOpenOrder(null); setReviewOrder(o) }} />
      )}
      {reviewOrder && (
        <ReviewModal isOpen onClose={() => { setReviewOrder(null); fetchData(true) }} order={reviewOrder} />
      )}
    </div>
  )
}

export default Dashboard
