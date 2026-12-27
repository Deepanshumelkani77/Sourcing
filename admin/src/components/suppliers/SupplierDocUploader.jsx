import React, { useCallback, useEffect, useRef, useState } from 'react'
import { apiError, deleteDocument, getDocumentLink, listDocuments, uploadSupplierDocument } from '../../services/supplierApi'
import { DOCUMENT_REVIEW, DOCUMENT_TYPES, fmtFileSize } from '../../utils/supplierConstants'
import { Badge, Button, Field, Icon, Input, Select, cx, toast } from './ui'

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp'
const ALLOWED_EXT = ['pdf', 'jpg', 'jpeg', 'png', 'webp']
const MAX_SIZE = 10 * 1024 * 1024

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '')
const expired = (d) => d && new Date(d) < new Date()
const queueId = () => `q${Date.now()}${Math.random().toString(36).slice(2, 6)}`

const DEFAULT_TEXT = {
  name: 'Certificate name',
  namePlaceholder: 'e.g. CE certificate, RoHS test report',
  upload: 'Upload certificate',
  uploaded: 'Document uploaded',
  confirmRemove: 'Remove this document?'
}

/*
 * Upload and list a supplier's private documents of some types, the same
 * uploader suppliers use on the portal.
 *   supplierId: saved supplier; leave empty for a supplier not created yet
 *   productId:  link uploads to this saved product and list only its files
 *   types:      document types offered (the first is the default)
 *   queue / onQueueChange: when the supplier or product is not saved yet,
 *     chosen files are kept in this list and uploaded by the caller later
 *     with uploadQueuedDocuments()
 *   single: only one document (e.g. the business licence)
 */
const SupplierDocUploader = ({ supplierId, productId = null, types, text = {}, showDetails = true, single = false, queue = null, onQueueChange = null, canDelete = true }) => {
  const T = { ...DEFAULT_TEXT, ...text }
  const queued = typeof onQueueChange === 'function'
  const BLANK = { documentType: types[0], title: '', documentNumber: '', expiryDate: '' }
  const input = useRef(null)
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(!queued)
  const [meta, setMeta] = useState(BLANK)
  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(async () => {
    if (queued || !supplierId) return
    try {
      const res = await listDocuments(supplierId)
      const pid = (d) => (d.product && typeof d.product === 'object' ? d.product._id : d.product)
      setDocs((res.data || []).filter((d) => (productId ? pid(d) === productId : !pid(d) && types.includes(d.documentType))))
    } catch {
      setDocs([])
    } finally {
      setLoading(false)
    }
  }, [supplierId, productId, queued, types.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])

  const list = queued ? queue || [] : docs
  const full = single && list.length > 0

  const choose = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const ext = f.name.split('.').pop().toLowerCase()
    if (!ALLOWED_EXT.includes(ext)) return toast('Files must be PDF, JPG, PNG or WEBP', 'error')
    if (f.size > MAX_SIZE) return toast('File is too large (maximum 10 MB)', 'error')
    setFile(f)
    if (!meta.title.trim()) setMeta((m) => ({ ...m, title: T.defaultTitle || f.name.replace(/\.[^.]+$/, '').slice(0, 120) }))
  }

  const add = async () => {
    if (!file) return toast('Please choose a file', 'error')
    const title = (meta.title.trim() || T.defaultTitle || '').trim()
    if (!title) return toast(`Please enter the ${T.name.toLowerCase()}`, 'error')
    const clean = { ...meta, title }
    if (queued) {
      onQueueChange([...(queue || []), { id: queueId(), file, meta: clean }])
      setMeta(BLANK)
      setFile(null)
      return
    }
    setUploading(true)
    setProgress(0)
    try {
      const res = await uploadSupplierDocument(supplierId, file, { ...clean, ...(productId ? { product: productId } : {}) }, setProgress)
      setDocs((l) => [res.data, ...l])
      setMeta(BLANK)
      setFile(null)
      toast(T.uploaded)
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
    } finally {
      setUploading(false)
    }
  }

  const view = async (doc) => {
    const win = window.open('', '_blank')
    if (win) win.opener = null
    try {
      const res = await getDocumentLink(supplierId, doc._id)
      if (win) win.location.href = res.data.url
      else window.location.href = res.data.url
    } catch (err) {
      win?.close()
      toast(apiError(err, 'Could not open the document'), 'error')
    }
  }

  const remove = async (doc) => {
    if (queued) return onQueueChange(queue.filter((x) => x.id !== doc.id))
    if (!window.confirm(T.confirmRemove)) return
    setBusyId(doc._id)
    try {
      await deleteDocument(supplierId, doc._id)
      setDocs((l) => l.filter((d) => d._id !== doc._id))
      toast('Document removed')
    } catch (err) {
      toast(apiError(err, 'Could not remove the document'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <div className="h-16 animate-pulse rounded-xl bg-gray-50" />

  return (
    <div className="space-y-3">
      {list.length > 0 && (
        <ul className="space-y-2">
          {list.map((d) => {
            const m = queued ? d.meta : d
            const review = DOCUMENT_REVIEW[d.reviewStatus] || DOCUMENT_REVIEW.pending
            return (
              <li key={d.id || d._id} className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-3">
                <span className={cx('flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg', queued ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600')}>
                  <Icon name="doc" className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-gray-800">{m.title}</p>
                    {queued ? (
                      <Badge className="bg-amber-50 text-amber-700">Ready to upload</Badge>
                    ) : (
                      <Badge className={review.badge}>{review.label}</Badge>
                    )}
                    {!queued && expired(d.expiryDate) && <Badge className="bg-red-50 text-red-700">Expired</Badge>}
                  </div>
                  <p className="text-xs text-gray-500">
                    {[DOCUMENT_TYPES[m.documentType] || 'Document', m.documentNumber, m.expiryDate && `Valid until ${fmtDate(m.expiryDate)}`, (queued ? d.file?.size : d.file?.size) && fmtFileSize(d.file.size)].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 text-xs font-semibold">
                  {!queued && <button type="button" onClick={() => view(d)} className="text-gray-600 hover:text-[#F41703]">View</button>}
                  {(queued || canDelete) && (
                    <button type="button" onClick={() => remove(d)} disabled={busyId === d._id} className="text-red-600 hover:text-red-700">Remove</button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {!full && (
        <div className="min-w-0 rounded-xl border border-dashed border-gray-300 bg-gray-50/60 p-4">
          <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={choose} aria-label={`Choose ${T.name.toLowerCase()} file`} />
          {(types.length > 1 || !T.defaultTitle || showDetails) && (
            <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {types.length > 1 && (
                <Field label="Document type">
                  <Select value={meta.documentType} onChange={(e) => setMeta((m) => ({ ...m, documentType: e.target.value }))} options={types.map((k) => ({ value: k, label: DOCUMENT_TYPES[k] }))} />
                </Field>
              )}
              {!T.defaultTitle && (
                <Field label={T.name} required className={types.length > 1 ? undefined : 'sm:col-span-2'}>
                  <Input value={meta.title} onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))} placeholder={T.namePlaceholder} maxLength={120} />
                </Field>
              )}
              {showDetails && (
                <>
                  <Field label="Certificate number">
                    <Input value={meta.documentNumber} onChange={(e) => setMeta((m) => ({ ...m, documentNumber: e.target.value }))} placeholder="Optional" maxLength={80} />
                  </Field>
                  <Field label="Valid until">
                    <Input type="date" value={meta.expiryDate} onChange={(e) => setMeta((m) => ({ ...m, expiryDate: e.target.value }))} />
                  </Field>
                </>
              )}
            </div>
          )}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={uploading}
              className={cx('flex min-w-0 flex-1 items-center gap-2 truncate rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-left text-sm transition', file ? 'text-gray-800' : 'text-gray-500 hover:border-[#F41703] hover:text-[#F41703]')}
            >
              <Icon name={file ? 'doc' : 'upload'} className="h-4 w-4 flex-shrink-0" />
              <span className="truncate">{file ? `${file.name} · ${fmtFileSize(file.size)}` : 'Choose file (PDF, JPG, PNG or WEBP, up to 10 MB)'}</span>
            </button>
            <Button icon={queued ? 'plus' : 'upload'} onClick={add} loading={uploading} disabled={!file}>
              {uploading ? `Uploading… ${progress}%` : queued ? 'Add to list' : T.upload}
            </Button>
          </div>
          <p className="mt-2 text-xs text-gray-400">{queued ? `Uploaded when you click ${T.saveLabel || 'Save'}. Stored privately.` : 'Stored privately.'}</p>
        </div>
      )}
    </div>
  )
}

// Upload files kept by a queued uploader once the supplier (and product) exist. Returns the number that failed.
export const uploadQueuedDocuments = async (supplierId, queue = [], productId = null) => {
  let failed = 0
  for (const q of queue) {
    try {
      await uploadSupplierDocument(supplierId, q.file, { ...q.meta, ...(productId ? { product: productId } : {}) })
    } catch {
      failed += 1
    }
  }
  return failed
}

export default SupplierDocUploader
