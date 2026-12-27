import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  listDocuments,
  uploadSupplierDocument,
  updateDocument,
  reviewDocument,
  getDocumentLink,
  deleteDocument,
  apiError
} from '../../../services/supplierApi'
import {
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_OPTIONS,
  DOCUMENT_REVIEW,
  fmtDate,
  fmtDateTime,
  fmtFileSize,
  toInputDate,
  userName,
  daysUntil,
  PORTAL_SOURCE_LABEL
} from '../../../utils/supplierConstants'
import {
  Card,
  Button,
  Icon,
  MapBadge,
  Modal,
  ConfirmModal,
  Field,
  Input,
  Select,
  Textarea,
  EmptyState,
  PageLoader,
  ErrorBanner,
  FilterChips,
  toast,
  cx
} from '../../../components/suppliers/ui'

const MAX_SIZE = 15 * 1024 * 1024
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx'
const ALLOWED_EXT = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'doc', 'docx', 'xls', 'xlsx']
const TH = 'px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500'

const EMPTY_META = { title: '', documentType: 'business_licence', documentTypeOther: '', documentNumber: '', issuingAuthority: '', issueDate: '', expiryDate: '', notes: '' }

const expiryState = (doc) => {
  if (!doc.expiryDate || doc.reviewStatus === 'rejected') return null
  const d = daysUntil(doc.expiryDate)
  if (d < 0) return 'expired'
  if (d <= 30) return 'expiring'
  return null
}

const ExpiryCell = ({ doc }) => {
  if (!doc.expiryDate) return <span className="text-gray-400">No expiry</span>
  const d = daysUntil(doc.expiryDate)
  const state = expiryState(doc)
  return (
    <div>
      <span className={cx(state === 'expired' && 'font-semibold text-red-600', state === 'expiring' && 'font-semibold text-amber-600', !state && 'text-gray-700')}>
        {fmtDate(doc.expiryDate)}
      </span>
      {state === 'expired' && <p className="text-xs text-red-600">Expired {-d} day{d === -1 ? '' : 's'} ago</p>}
      {state === 'expiring' && <p className="text-xs text-amber-600">{d === 0 ? 'Expires today' : `Expires in ${d} day${d === 1 ? '' : 's'}`}</p>}
    </div>
  )
}

const MetaFields = ({ meta, set }) => (
  <>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Title" required>
        <Input value={meta.title} onChange={(e) => set('title', e.target.value)} />
      </Field>
      <Field label="Document type">
        <Select value={meta.documentType} onChange={(e) => set('documentType', e.target.value)} options={DOCUMENT_TYPE_OPTIONS} />
      </Field>
      {meta.documentType === 'other' && (
        <Field label="Specify document type">
          <Input value={meta.documentTypeOther} onChange={(e) => set('documentTypeOther', e.target.value)} maxLength={100} placeholder="e.g. Fire safety certificate" />
        </Field>
      )}
      <Field label="Document / certificate no.">
        <Input value={meta.documentNumber} onChange={(e) => set('documentNumber', e.target.value)} />
      </Field>
      <Field label="Issuing authority">
        <Input value={meta.issuingAuthority} onChange={(e) => set('issuingAuthority', e.target.value)} placeholder="e.g. SAMR Ningbo, SGS, TÜV" />
      </Field>
      <Field label="Issue date">
        <Input type="date" value={meta.issueDate} onChange={(e) => set('issueDate', e.target.value)} />
      </Field>
      <Field label="Expiry date" hint="Used for renewal reminders">
        <Input type="date" value={meta.expiryDate} onChange={(e) => set('expiryDate', e.target.value)} />
      </Field>
    </div>
    <Field label="Notes">
      <Textarea rows={2} value={meta.notes} onChange={(e) => set('notes', e.target.value)} />
    </Field>
  </>
)

const DocumentsTab = ({ supplier, perms, readOnly, onChanged }) => {
  const id = supplier._id
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')

  // upload
  const [uploadOpen, setUploadOpen] = useState(false)
  const [file, setFile] = useState(null)
  const [meta, setMeta] = useState(EMPTY_META)
  const [progress, setProgress] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInput = useRef(null)

  // edit / review / delete
  const [editing, setEditing] = useState(null)
  const [editMeta, setEditMeta] = useState(EMPTY_META)
  const [saving, setSaving] = useState(false)
  const [reviewing, setReviewing] = useState(null) // { doc, status }
  const [reviewNotes, setReviewNotes] = useState('')
  const [toDelete, setToDelete] = useState(null)
  const [busy, setBusy] = useState(false)

  const canWrite = perms.edit && !readOnly
  const canReview = perms.approve && !readOnly
  const canDelete = perms.remove && !readOnly

  const load = useCallback(async () => {
    try {
      const res = await listDocuments(id)
      setDocs(res.data || [])
      setError('')
    } catch (err) {
      setError(apiError(err, 'Failed to load documents'))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  const refresh = async () => {
    await load()
    onChanged?.()
  }

  /* ---------- upload ---------- */
  const openUpload = () => {
    setFile(null)
    setMeta(EMPTY_META)
    setProgress(0)
    setUploadOpen(true)
  }

  const chooseFile = (f) => {
    if (!f) return
    const ext = f.name.split('.').pop().toLowerCase()
    if (!ALLOWED_EXT.includes(ext)) return toast('Only PDF, JPG, PNG, WEBP, Word and Excel files are allowed', 'error')
    if (f.size > MAX_SIZE) return toast('File is too large (maximum 15 MB)', 'error')
    setFile(f)
    setMeta((m) => ({ ...m, title: m.title || f.name.replace(/\.[^.]+$/, '') }))
  }

  const submitUpload = async (e) => {
    e.preventDefault()
    if (!file) return toast('Please choose a file', 'error')
    if (!meta.title.trim()) return toast('Title is required', 'error')
    setUploading(true)
    setProgress(0)
    try {
      const res = await uploadSupplierDocument(id, file, meta, setProgress)
      toast(res.message || 'Document uploaded')
      setUploadOpen(false)
      await refresh()
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
    } finally {
      setUploading(false)
    }
  }

  /* ---------- view / download ---------- */
  const openFile = async (doc, download = false) => {
    // Open the window synchronously so the browser does not block it as a popup
    const win = download ? null : window.open('', '_blank')
    if (win) win.document.write('<p style="font-family:sans-serif;padding:24px;color:#555">Opening secure document…</p>')
    try {
      const res = await getDocumentLink(id, doc._id, download)
      const url = res.data?.url
      if (!url) throw new Error('No link returned')
      if (win) win.location.href = url
      else window.location.href = url
    } catch (err) {
      if (win) win.close()
      toast(apiError(err, 'Could not open the document'), 'error')
    }
  }

  /* ---------- edit metadata ---------- */
  const openEdit = (doc) => {
    setEditing(doc)
    setEditMeta({
      title: doc.title || '',
      documentType: doc.documentType || 'other',
      documentTypeOther: doc.documentTypeOther || '',
      documentNumber: doc.documentNumber || '',
      issuingAuthority: doc.issuingAuthority || '',
      issueDate: toInputDate(doc.issueDate),
      expiryDate: toInputDate(doc.expiryDate),
      notes: doc.notes || ''
    })
  }

  const saveEdit = async (e) => {
    e.preventDefault()
    if (!editMeta.title.trim()) return toast('Title is required', 'error')
    setSaving(true)
    try {
      const res = await updateDocument(id, editing._id, editMeta)
      toast(res.message || 'Document updated', res.message?.includes('review') ? 'info' : 'success')
      setEditing(null)
      await refresh()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  /* ---------- review ---------- */
  const openReview = (doc, status) => {
    setReviewing({ doc, status })
    setReviewNotes(status === 'pending' ? '' : doc.reviewerNotes || '')
  }

  const submitReview = async () => {
    if (reviewing.status === 'rejected' && !reviewNotes.trim()) return toast('Add a note explaining the rejection', 'error')
    setBusy(true)
    try {
      const res = await reviewDocument(id, reviewing.doc._id, reviewing.status, reviewNotes)
      toast(res.message || 'Review saved')
      setReviewing(null)
      await refresh()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  /* ---------- delete ---------- */
  const confirmDelete = async () => {
    setBusy(true)
    try {
      const res = await deleteDocument(id, toDelete._id)
      toast(res.message || 'Document deleted')
      setToDelete(null)
      await refresh()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <PageLoader />

  const counts = {
    all: docs.length,
    pending: docs.filter((d) => d.reviewStatus === 'pending').length,
    expiring: docs.filter((d) => expiryState(d) === 'expiring').length,
    expired: docs.filter((d) => expiryState(d) === 'expired').length
  }
  const visible = docs.filter((d) =>
    filter === 'all' ? true : filter === 'pending' ? d.reviewStatus === 'pending' : expiryState(d) === filter
  )

  const reviewTitle = reviewing
    ? reviewing.status === 'approved' ? 'Approve document' : reviewing.status === 'rejected' ? 'Reject document' : 'Reset review to pending'
    : ''

  return (
    <>
      <Card
        title="Documents"
        subtitle="Business licences, certificates, test reports, audit and inspection reports."
        actions={canWrite && <Button size="sm" icon="upload" onClick={openUpload}>Upload document</Button>}
        noBody
      >
        <div className="flex flex-col gap-3 border-b border-gray-100 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <FilterChips
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'pending', label: 'Pending review', count: counts.pending },
              { value: 'expiring', label: 'Expiring ≤30 days', count: counts.expiring },
              { value: 'expired', label: 'Expired', count: counts.expired }
            ]}
          />
          <p className="flex items-center gap-1.5 text-xs text-gray-500">
            <Icon name="shield" className="h-3.5 w-3.5" />
            Files are stored privately. Links expire after 5 minutes.
          </p>
        </div>

        {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}

        {visible.length === 0 ? (
          <EmptyState
            icon="doc"
            title={docs.length ? 'No documents match this filter' : 'No documents uploaded'}
            message={docs.length ? undefined : 'Upload the business licence, certificates and inspection reports so they can be reviewed for verification.'}
            action={!docs.length && canWrite && <Button size="sm" icon="upload" onClick={openUpload}>Upload document</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className={TH}>Document</th>
                  <th className={TH}>Number</th>
                  <th className={TH}>Issued</th>
                  <th className={TH}>Expiry</th>
                  <th className={TH}>Review</th>
                  <th className={TH}>Uploaded</th>
                  <th className={`${TH} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {visible.map((d) => (
                  <tr key={d._id} className="align-top hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-red-50 text-[10px] font-bold uppercase text-[#F41703]">
                          {(d.file?.format || d.file?.originalName?.split('.').pop() || 'doc').slice(0, 4)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900">{d.title}</p>
                          <p className="text-xs text-gray-500">{d.documentType === 'other' && d.documentTypeOther ? `Other – ${d.documentTypeOther}` : DOCUMENT_TYPES[d.documentType] || d.documentType}</p>
                          <p className="max-w-[220px] truncate text-xs text-gray-400" title={d.file?.originalName}>
                            {d.file?.originalName} {d.file?.size ? `· ${fmtFileSize(d.file.size)}` : ''}
                          </p>
                          {d.product?.productName && <p className="text-xs font-medium text-emerald-700">For product: {d.product.productName}</p>}
                          {d.notes && <p className="mt-1 max-w-xs text-xs text-gray-500">{d.notes}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {d.documentNumber || '—'}
                      {d.issuingAuthority && <p className="text-xs text-gray-400">{d.issuingAuthority}</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{fmtDate(d.issueDate)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm"><ExpiryCell doc={d} /></td>
                    <td className="px-4 py-3 text-sm">
                      <MapBadge map={DOCUMENT_REVIEW} value={d.reviewStatus} />
                      {d.reviewedBy && (
                        <p className="mt-1 text-xs text-gray-500">{userName(d.reviewedBy)} · {fmtDate(d.reviewedAt)}</p>
                      )}
                      {d.reviewerNotes && <p className="mt-0.5 max-w-[200px] text-xs italic text-gray-500">“{d.reviewerNotes}”</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500">
                      {d.source === 'supplier_portal' ? (
                        <p className="font-medium text-indigo-700">{PORTAL_SOURCE_LABEL}</p>
                      ) : (
                        <p className="text-gray-700">{userName(d.uploadedBy)}</p>
                      )}
                      <p>{fmtDateTime(d.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 text-sm font-medium">
                        <button onClick={() => openFile(d)} className="text-blue-600 hover:text-blue-900">View</button>
                        <button onClick={() => openFile(d, true)} className="text-gray-600 hover:text-gray-900">Download</button>
                        {canWrite && <button onClick={() => openEdit(d)} className="text-gray-600 hover:text-gray-900">Edit</button>}
                        {canReview && d.reviewStatus !== 'approved' && (
                          <button onClick={() => openReview(d, 'approved')} className="text-emerald-600 hover:text-emerald-800">Approve</button>
                        )}
                        {canReview && d.reviewStatus !== 'rejected' && (
                          <button onClick={() => openReview(d, 'rejected')} className="text-amber-600 hover:text-amber-800">Reject</button>
                        )}
                        {canReview && d.reviewStatus !== 'pending' && (
                          <button onClick={() => openReview(d, 'pending')} className="text-gray-500 hover:text-gray-800">Reset</button>
                        )}
                        {canDelete && <button onClick={() => setToDelete(d)} className="text-red-600 hover:text-red-800">Delete</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Upload */}
      <Modal
        open={uploadOpen}
        title="Upload document"
        subtitle={supplier.companyName}
        onClose={() => !uploading && setUploadOpen(false)}
        footer={
          <>
            <Button variant="secondary" disabled={uploading} onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" form="supplier-doc-upload" icon="upload" loading={uploading} disabled={!file}>Upload</Button>
          </>
        }
      >
        <form id="supplier-doc-upload" onSubmit={submitUpload} className="space-y-4">
          <div
            onClick={() => fileInput.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); chooseFile(e.dataTransfer.files?.[0]) }}
            className={cx(
              'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition',
              dragOver ? 'border-[#F41703] bg-red-50' : file ? 'border-emerald-300 bg-emerald-50' : 'border-gray-300 hover:border-gray-400'
            )}
          >
            <input ref={fileInput} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = '' }} />
            <Icon name={file ? 'check' : 'upload'} className={cx('mb-2 h-8 w-8', file ? 'text-emerald-600' : 'text-gray-400')} />
            {file ? (
              <>
                <p className="text-sm font-semibold text-gray-900">{file.name}</p>
                <p className="text-xs text-gray-500">{fmtFileSize(file.size)} · click to choose a different file</p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-gray-800">Drop a file here or click to browse</p>
                <p className="text-xs text-gray-500">PDF, JPG, PNG, WEBP, Word or Excel · max 15 MB</p>
              </>
            )}
          </div>
          {uploading && (
            <div>
              <div className="mb-1 flex justify-between text-xs text-gray-500"><span>Uploading…</span><span>{progress}%</span></div>
              <div className="h-2 rounded-full bg-gray-100"><div className="h-2 rounded-full bg-[#F41703] transition-all" style={{ width: `${progress}%` }} /></div>
            </div>
          )}
          <MetaFields meta={meta} set={(k, v) => setMeta((m) => ({ ...m, [k]: v }))} />
          <p className="flex items-center gap-1.5 text-xs text-gray-500">
            <Icon name="shield" className="h-3.5 w-3.5" />
            Files are stored privately. Links expire after 5 minutes. New documents start as “Pending review”.
          </p>
        </form>
      </Modal>

      {/* Edit metadata */}
      <Modal
        open={!!editing}
        title="Edit document details"
        subtitle={editing?.file?.originalName}
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" form="supplier-doc-edit" loading={saving}>Save changes</Button>
          </>
        }
      >
        <form id="supplier-doc-edit" onSubmit={saveEdit} className="space-y-4">
          {editing?.reviewStatus === 'approved' && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              This document is approved. Changing its type, number, issue or expiry date sends it back for review.
            </p>
          )}
          <MetaFields meta={editMeta} set={(k, v) => setEditMeta((m) => ({ ...m, [k]: v }))} />
        </form>
      </Modal>

      {/* Review */}
      <Modal
        open={!!reviewing}
        title={reviewTitle}
        subtitle={reviewing?.doc?.title}
        size="sm"
        onClose={() => setReviewing(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReviewing(null)}>Cancel</Button>
            <Button
              variant={reviewing?.status === 'approved' ? 'success' : reviewing?.status === 'rejected' ? 'danger' : 'primary'}
              loading={busy}
              disabled={reviewing?.status === 'rejected' && !reviewNotes.trim()}
              onClick={submitReview}
            >
              {reviewing?.status === 'approved' ? 'Approve' : reviewing?.status === 'rejected' ? 'Reject' : 'Reset to pending'}
            </Button>
          </>
        }
      >
        <p className="mb-4 text-sm text-gray-600">
          {reviewing?.status === 'approved' && 'Confirm the document is genuine, matches the supplier details and is valid for the relevant scope.'}
          {reviewing?.status === 'rejected' && 'Explain why the document is not acceptable (e.g. expired, wrong company name, scope does not cover the product).'}
          {reviewing?.status === 'pending' && 'The document will need to be reviewed again.'}
        </p>
        <Field label={reviewing?.status === 'rejected' ? 'Reason' : 'Reviewer notes'} required={reviewing?.status === 'rejected'}>
          <Textarea rows={3} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} />
        </Field>
      </Modal>

      <ConfirmModal
        open={!!toDelete}
        title="Delete document"
        confirmLabel="Delete"
        busy={busy}
        message={<p>Permanently delete <b>{toDelete?.title}</b> and its file? This cannot be undone.</p>}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
    </>
  )
}

export default DocumentsTab
