import React, { useCallback, useEffect, useRef, useState } from 'react'
import { apiError, deleteSupplierDocument, getSupplierDocumentLink, listSupplierDocuments, uploadSupplierDocument } from '../../../services/supplierPortalApi'
import { DOCUMENT_REVIEW, fmtFileSize } from '../../../utils/supplierOptions'
import { Badge, ICONS, Icon, cx, toast } from './ui'
import { tx } from '../../../utils/portalText'

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp'
const ALLOWED_EXT = ['pdf', 'jpg', 'jpeg', 'png', 'webp']
const MAX_SIZE = 10 * 1024 * 1024

/*
 * Business licence upload on the Company information step. It is stored as a
 * normal document (type "Business licence"), so it also appears under
 * Documents, goes through the team's review and counts towards verification.
 */
const BusinessLicenceField = ({ documentNumber, onChanged, compact = false }) => {
  const input = useRef(null)
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await listSupplierDocuments()
      setDocs((res.data || []).filter((d) => d.documentType === 'business_licence'))
    } catch {
      setDocs([])
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  // The licence to show: an approved or pending one first, otherwise the latest
  const current = docs.find((d) => d.reviewStatus !== 'rejected') || docs[0] || null
  const canUpload = !current || current.reviewStatus === 'rejected'

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const ext = file.name.split('.').pop().toLowerCase()
    if (!ALLOWED_EXT.includes(ext)) return toast('Business licence must be a PDF, JPG, PNG or WEBP file', 'error')
    if (file.size > MAX_SIZE) return toast('File is too large (maximum 10 MB)', 'error')
    setUploading(true)
    setProgress(0)
    try {
      const res = await uploadSupplierDocument(file, { documentType: 'business_licence', title: tx('Business licence'), documentNumber: documentNumber || '' }, setProgress)
      setDocs((list) => [res.data, ...list])
      toast('Business licence uploaded. Our team will review it.')
      onChanged?.()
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
      const res = await getSupplierDocumentLink(current._id)
      if (win) win.location.href = res.data.url
      else window.location.href = res.data.url
    } catch (err) {
      win?.close()
      toast(apiError(err, 'Could not open the document'), 'error')
    }
  }

  const withdraw = async () => {
    if (!window.confirm(tx('Remove this business licence? You can upload another one.'))) return
    setBusy(true)
    try {
      await deleteSupplierDocument(current._id)
      setDocs((list) => list.filter((d) => d._id !== current._id))
      toast('Business licence removed')
      onChanged?.()
    } catch (err) {
      toast(apiError(err, 'Could not remove the document'), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <div className="h-[68px] animate-pulse rounded-lg bg-gray-50" />

  const review = current && (DOCUMENT_REVIEW[current.reviewStatus] || DOCUMENT_REVIEW.pending)
  return (
    <div className="space-y-2">
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={pick} aria-label={tx('Upload business licence')} />
      {current && (
        <div className={cx('flex gap-3 rounded-lg border border-gray-200 bg-white', compact ? 'items-center p-2' : 'flex-col p-3 sm:flex-row sm:items-center')}>
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-red-50 text-[#F41703]">
            <Icon d={ICONS.file} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold text-gray-800">{current.file?.originalName || current.title}</p>
              <Badge className={review.badge}>{tx(review.label)}</Badge>
            </div>
            <p className="text-xs text-gray-500">
              {current.file?.size ? fmtFileSize(current.file.size) : ''}
              {current.reviewStatus === 'rejected' ? ` · ${tx('Please upload a clearer or valid copy.')}` : ''}
            </p>
          </div>
          <div className={cx('flex text-xs font-semibold', compact ? 'flex-col items-end gap-1' : 'gap-3')}>
            <button type="button" onClick={view} className="text-gray-600 hover:text-[#F41703]">{tx('View')}</button>
            {current.deletable && (
              <button type="button" onClick={withdraw} disabled={busy} className="text-red-600 hover:text-red-700">{tx('Remove')}</button>
            )}
          </div>
        </div>
      )}
      {canUpload && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={uploading}
          className={cx('flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed px-3 text-sm font-medium', compact ? 'py-2' : 'py-4', ' transition disabled:cursor-not-allowed',
            current ? 'border-red-200 text-red-600 hover:border-red-400' : 'border-gray-300 text-gray-600 hover:border-[#F41703] hover:text-[#F41703]')}
        >
          {uploading ? (
            <><span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />{tx('Uploading… {{n}}%', { n: progress })}</>
          ) : (
            <><Icon d={ICONS.upload} className="h-4 w-4" />{current ? tx('Upload a new business licence') : tx('Upload business licence')}</>
          )}
        </button>
      )}
      <p className="text-xs text-gray-400">
        {compact
          ? tx('营业执照 · PDF, JPG, PNG or WEBP, up to 10 MB')
          : tx('Clear photo or scan of your business licence (营业执照) · PDF, JPG, PNG or WEBP, up to 10 MB. Stored privately and only seen by our team.')}
      </p>
    </div>
  )
}

export default BusinessLicenceField
