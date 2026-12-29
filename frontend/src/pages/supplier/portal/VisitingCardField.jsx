import React, { useRef, useState } from 'react'
import { apiError, uploadContactCard } from '../../../services/supplierPortalApi'
import { ICONS, Icon, cx, toast } from './ui'
import { tx } from '../../../utils/portalText'

const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'
const MAX_BYTES = 5 * 1024 * 1024

const CARD_TEXT = {
  name: 'Visiting card',
  upload: 'Upload visiting card',
  open: 'Open visiting card',
  hint: 'Photo or scan of the business card · JPG, PNG, WEBP or PDF, up to 5 MB',
  added: 'Visiting card added. Click Save changes to keep it.',
  failed: 'Could not upload the visiting card',
  badType: 'Visiting card must be a JPG, PNG, WEBP image or a PDF',
  tooBig: 'Visiting card is too large (maximum 5 MB)'
}
export const LETTER_TEXT = {
  name: 'Authorization letter',
  upload: 'Upload authorization letter',
  open: 'Open authorization letter',
  hint: 'Signed and stamped letter from the company · JPG, PNG, WEBP or PDF, up to 5 MB',
  added: 'Authorization letter added. Click Save changes to keep it.',
  failed: 'Could not upload the authorization letter',
  badType: 'Authorization letter must be a JPG, PNG, WEBP image or a PDF',
  tooBig: 'Authorization letter is too large (maximum 5 MB)'
}

// Upload, preview, replace or remove a contact person's file: their business card, or with
// text={LETTER_TEXT} the company's authorization letter
const VisitingCardField = ({ value, onChange, disabled, text = CARD_TEXT }) => {
  const T = { ...CARD_TEXT, ...text }
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const isPdf = value && (value.format === 'pdf' || /\.pdf($|\?)/i.test(value.url))

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!ACCEPT.split(',').includes(file.type)) return toast(T.badType, 'error')
    if (file.size > MAX_BYTES) return toast(T.tooBig, 'error')
    setBusy(true)
    try {
      const res = await uploadContactCard(file)
      onChange(res.data)
      toast(T.added)
    } catch (err) {
      toast(apiError(err, T.failed), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={pick} aria-label={tx(T.upload)} />
      {value?.url ? (
        <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-2">
          <a href={value.url} target="_blank" rel="noopener noreferrer" className="flex h-14 w-24 flex-shrink-0 items-center justify-center overflow-hidden rounded-md bg-gray-50 ring-1 ring-gray-200" title={tx(T.open)}>
            {isPdf ? (
              <span className="text-xs font-bold text-[#F41703]">PDF</span>
            ) : (
              <img src={value.url} alt={tx(T.name)} className="h-full w-full object-cover" />
            )}
          </a>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-gray-700">{value.name || tx(T.name)}</p>
            <div className="mt-1 flex gap-3 text-xs font-semibold">
              <a href={value.url} target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-[#F41703]">{tx('View')}</a>
              {!disabled && (
                <>
                  <button type="button" onClick={() => input.current?.click()} disabled={busy} className="text-gray-600 hover:text-[#F41703]">{busy ? tx('Uploading…') : tx('Replace')}</button>
                  <button type="button" onClick={() => onChange(null)} disabled={busy} className="text-red-600 hover:text-red-700">{tx('Remove')}</button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => input.current?.click()}
          className={cx('flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 px-3 py-3 text-sm font-medium text-gray-600 transition hover:border-[#F41703] hover:text-[#F41703] disabled:cursor-not-allowed disabled:opacity-60')}
        >
          {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon d={ICONS.upload} className="h-4 w-4" />}
          {busy ? tx('Uploading…') : tx(T.upload)}
        </button>
      )}
      <p className="mt-1 text-xs text-gray-400">{tx(T.hint)}</p>
    </div>
  )
}

export default VisitingCardField
