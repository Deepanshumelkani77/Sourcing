import React, { useCallback, useEffect, useRef, useState } from 'react'
import { apiError, deleteDocument, getDocumentLink, listDocuments, uploadSupplierDocument } from '../../services/supplierApi'
import { DOCUMENT_REVIEW, fmtFileSize } from '../../utils/supplierConstants'
import { Badge, Icon, cx, toast } from './ui'

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp'
const ALLOWED_EXT = ['pdf', 'jpg', 'jpeg', 'png', 'webp']
const MAX_SIZE = 10 * 1024 * 1024

/*
 * Business licence upload on Company information, the same compact field
 * suppliers see on the portal. Stored as a "Business licence" document.
 *   supplierId: saved supplier, the file uploads straight away
 *   queue / onQueueChange: new supplier, the file is kept and uploaded after
 *     the supplier is created (see uploadQueuedDocuments)
 */
const BusinessLicenceField = ({ supplierId, documentNumber = '', canDelete = true, queue = null, onQueueChange = null }) => {
  const queued = typeof onQueueChange === 'function'
  const input = useRef(null)
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(!queued)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (queued || !supplierId) return
    try {
      const res = await listDocuments(supplierId)
      setDocs((res.data || []).filter((d) => d.documentType === 'business_licence'))
    } catch {
      setDocs([])
    } finally {
      setLoading(false)
    }
  }, [supplierId, queued])
  useEffect(() => { load() }, [load])

  const pending = queued ? (queue || [])[0] : null
  // The licence to show: an approved or pending one first, otherwise the latest
  const current = queued ? null : docs.find((d) => d.reviewStatus !== 'rejected') || docs[0] || null
  const canUpload = queued ? !pending : !current || current.reviewStatus === 'rejected'

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const ext = file.name.split('.').pop().toLowerCase()
    if (!ALLOWED_EXT.includes(ext)) return toast('Business licence must be a PDF, JPG, PNG or WEBP file', 'error')
    if (file.size > MAX_SIZE) return toast('File is too large (maximum 10 MB)', 'error')
    const meta = { documentType: 'business_licence', title: 'Business licence', documentNumber: documentNumber || '' }
    if (queued) return onQueueChange([{ id: `q${Date.now()}`, file, meta }])
    setUploading(true)
    setProgress(0)
    try {
      const res = await uploadSupplierDocument(supplierId, file, meta, setProgress)
      setDocs((list) => [res.data, ...list])
      toast('Business licence uploaded')
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
    } finally {
      setUploading(false)
    }
  }

  const view = async () => {
    const win = window.open('', '_blank')
    if (win) win.opener = null
    try {
      const res = await getDocumentLink(supplierId, current._id)
      if (win) win.location.href = res.data.url
      else window.location.href = res.data.url
    } catch (err) {
      win?.close()
      toast(apiError(err, 'Could not open the document'), 'error')
    }
  }

  const remove = async () => {
    if (queued) return onQueueChange([])
    if (!window.confirm('Remove this business licence? You can upload another one.')) return
    setBusy(true)
    try {
      await deleteDocument(supplierId, current._id)
      setDocs((list) => list.filter((d) => d._id !== current._id))
      toast('Business licence removed')
    } catch (err) {
      toast(apiError(err, 'Could not remove the document'), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <div className="h-[68px] animate-pulse rounded-lg bg-gray-50" />

  const review = current && (DOCUMENT_REVIEW[current.reviewStatus] || DOCUMENT_REVIEW.pending)
  const shown = pending || current
  return (
    <div className="space-y-2">
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={pick} aria-label="Upload business licence" />
      {shown && (
        <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-2">
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-red-50 text-[#F41703]">
            <Icon name="doc" className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold text-gray-800">{pending ? pending.file.name : current.file?.originalName || current.title}</p>
              {pending ? <Badge className="bg-amber-50 text-amber-700">Ready to upload</Badge> : <Badge className={review.badge}>{review.label}</Badge>}
            </div>
            <p className="text-xs text-gray-500">
              {fmtFileSize(pending ? pending.file.size : current.file?.size) || ''}
              {current?.reviewStatus === 'rejected' ? ' · Rejected, upload a clearer or valid copy.' : ''}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 text-xs font-semibold">
            {current && <button type="button" onClick={view} className="text-gray-600 hover:text-[#F41703]">View</button>}
            {(pending || canDelete) && (
              <button type="button" onClick={remove} disabled={busy} className="text-red-600 hover:text-red-700">Remove</button>
            )}
          </div>
        </div>
      )}
      {canUpload && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={uploading}
          className={cx('flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed',
            current ? 'border-red-200 text-red-600 hover:border-red-400' : 'border-gray-300 text-gray-600 hover:border-[#F41703] hover:text-[#F41703]')}
        >
          {uploading ? (
            <><span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />Uploading… {progress}%</>
          ) : (
            <><Icon name="upload" className="h-4 w-4" />{current ? 'Upload a new business licence' : 'Upload business licence'}</>
          )}
        </button>
      )}
      <p className="text-xs text-gray-400">
        营业执照 · PDF, JPG, PNG or WEBP, up to 10 MB{pending ? ' · uploaded when you click Create supplier' : ''}
      </p>
    </div>
  )
}

export default BusinessLicenceField
