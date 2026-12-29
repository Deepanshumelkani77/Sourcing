import React, { useEffect, useMemo, useRef, useState } from 'react'
import { apiError, deleteDocument, getDocumentLink, listDocuments, uploadSupplierDocument } from '../../services/supplierApi'
import { DOCUMENT_REVIEW, fmtFileSize } from '../../utils/supplierConstants'
import { Badge, Button, Field, Icon, Input, Select, cx, toast } from './ui'

/*
 * Company certifications, the same picker suppliers use on the portal.
 *   value / onChange: certification names saved on the supplier (business.certifications)
 *   supplierId: saved supplier; files upload straight away
 *   queue / onQueueChange: supplier not created yet; files are kept here and
 *     uploaded after saving with uploadQueuedDocuments()
 */

export const CERT_GROUPS = [
  {
    key: 'management',
    title: 'Quality & management systems',
    docType: 'iso_certificate',
    items: [
      { name: 'ISO 9001', desc: 'Quality management' },
      { name: 'ISO 14001', desc: 'Environmental management' },
      { name: 'ISO 45001', desc: 'Occupational health & safety' },
      { name: 'IATF 16949', desc: 'Automotive quality' },
      { name: 'ISO 13485', desc: 'Medical devices quality' },
      { name: 'ISO 22000 / HACCP', desc: 'Food safety' },
      { name: 'ISO 50001', desc: 'Energy management' }
    ]
  },
  {
    key: 'compliance',
    title: 'Product compliance & market access',
    docType: 'other',
    items: [
      { name: 'CE', desc: 'European Union' },
      { name: 'RoHS', desc: 'Restricted substances, EU' },
      { name: 'REACH', desc: 'Chemical safety, EU' },
      { name: 'FDA', desc: 'United States' },
      { name: 'UL', desc: 'Safety, USA & Canada' },
      { name: 'FCC', desc: 'Electronics, USA' },
      { name: 'BIS', desc: 'Bureau of Indian Standards' },
      { name: 'CCC', desc: 'China Compulsory Certification' },
      { name: 'GMP', desc: 'Good manufacturing practice' }
    ]
  },
  {
    key: 'audit',
    title: 'Social & factory audits',
    docType: 'factory_audit',
    items: [
      { name: 'BSCI', desc: 'Social compliance audit' },
      { name: 'SGS', desc: 'Factory audit / inspection' },
      { name: 'Sedex / SMETA', desc: 'Ethical trade audit' },
      { name: 'WRAP', desc: 'Apparel production' },
      { name: 'TÜV', desc: 'Testing & certification' },
      { name: 'Intertek', desc: 'Testing & audit' }
    ]
  },
  {
    key: 'export',
    title: 'Trade & export',
    docType: 'export_licence',
    items: [
      { name: 'Export licence', desc: 'Import & export rights' },
      { name: 'AEO', desc: 'Authorised Economic Operator' }
    ]
  }
]

const CATALOGUE = CERT_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.key, docType: g.docType })))
const findCert = (name) => CATALOGUE.find((c) => c.name.toLowerCase() === String(name).toLowerCase())
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()
const COMPANY_CERT_TYPES = ['iso_certificate', 'factory_audit', 'export_licence', 'other']

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp'
const ALLOWED_EXT = ['pdf', 'jpg', 'jpeg', 'png', 'webp']
const MAX_SIZE = 10 * 1024 * 1024
const MAX_CERTS = 30
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '')
const daysLeft = (d) => (d ? Math.ceil((new Date(d) - new Date()) / 86400000) : null)
const queueId = () => `q${Date.now()}${Math.random().toString(36).slice(2, 6)}`

const OTHER = '__other'
const BLANK = { cert: '', otherName: '', documentNumber: '', issuingAuthority: '', issueDate: '', expiryDate: '' }

// Document details sent with the file
const docMeta = (name, meta) => {
  const documentType = findCert(name)?.docType || 'other'
  return { documentType, ...(documentType === 'other' ? { documentTypeOther: 'Company certification' } : {}), title: name, ...meta }
}

/* ---------- choose a certification, fill its details, attach the file ---------- */
const CertForm = ({ fixedName = null, taken = [], queued, onSave, onCancel, canCancel = true }) => {
  const [f, setF] = useState(BLANK)
  const [file, setFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState(0)
  const input = useRef(null)
  const set = (k, val) => setF((s) => ({ ...s, [k]: val }))
  const name = fixedName || (f.cert === OTHER ? f.otherName.trim() : f.cert)
  const known = findCert(name)

  const choose = (e) => {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return
    const ext = picked.name.split('.').pop().toLowerCase()
    if (!ALLOWED_EXT.includes(ext)) return toast('Certificates must be PDF, JPG, PNG or WEBP files', 'error')
    if (picked.size > MAX_SIZE) return toast('File is too large (maximum 10 MB)', 'error')
    setFile(picked)
  }

  const save = async () => {
    if (!name) return toast(f.cert === OTHER ? 'Please enter the certification name' : 'Please select a certification', 'error')
    if (!fixedName && taken.some((t) => same(t, name))) return toast(`${name} is already in the list`, 'error')
    if (f.issueDate && f.expiryDate && f.expiryDate <= f.issueDate) return toast('The expiry date must be after the issue date', 'error')
    if (fixedName && !file) return toast('Please choose the certificate file', 'error')
    setSaving(true)
    setProgress(0)
    const ok = await onSave({ name, file, meta: { documentNumber: f.documentNumber.trim(), issuingAuthority: f.issuingAuthority.trim(), issueDate: f.issueDate, expiryDate: f.expiryDate } }, setProgress)
    setSaving(false)
    if (ok) {
      setF(BLANK)
      setFile(null)
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 sm:p-5">
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={choose} aria-label="Choose certificate file" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {fixedName ? (
          <p className="text-sm font-semibold text-gray-900 sm:col-span-2 lg:col-span-4">Upload the {fixedName} certificate</p>
        ) : (
          <>
            <Field label="Certification" required className={f.cert === OTHER ? 'lg:col-span-2' : 'sm:col-span-2 lg:col-span-4'}>
              <Select value={f.cert} onChange={(e) => set('cert', e.target.value)} placeholder="Select a certification" aria-label="Certification">
                {CERT_GROUPS.map((g) => (
                  <optgroup key={g.key} label={g.title}>
                    {g.items.map((i) => {
                      const used = taken.some((t) => same(t, i.name))
                      return <option key={i.name} value={i.name} disabled={used}>{`${i.name} – ${i.desc}${used ? ' (added)' : ''}`}</option>
                    })}
                  </optgroup>
                ))}
                <optgroup label="Not listed">
                  <option value={OTHER}>Other certification…</option>
                </optgroup>
              </Select>
            </Field>
            {f.cert === OTHER && (
              <Field label="Certification name" required className="lg:col-span-2">
                <Input value={f.otherName} onChange={(e) => set('otherName', e.target.value)} placeholder="e.g. GOTS, OEKO-TEX, KC" maxLength={60} autoFocus />
              </Field>
            )}
          </>
        )}
        <Field label="Certificate number">
          <Input value={f.documentNumber} onChange={(e) => set('documentNumber', e.target.value)} maxLength={80} placeholder="As printed on the certificate" />
        </Field>
        <Field label="Issued by">
          <Input value={f.issuingAuthority} onChange={(e) => set('issuingAuthority', e.target.value)} maxLength={120} placeholder="e.g. SGS, TÜV, BV" />
        </Field>
        <Field label="Issue date">
          <Input type="date" value={f.issueDate} onChange={(e) => set('issueDate', e.target.value)} />
        </Field>
        <Field label="Valid until">
          <Input type="date" value={f.expiryDate} min={f.issueDate || undefined} onChange={(e) => set('expiryDate', e.target.value)} />
        </Field>
        <div className="sm:col-span-2 lg:col-span-4">
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-gray-500">Certificate file{fixedName && <span className="ml-0.5 text-[#F41703]">*</span>}</p>
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={saving}
            className={cx(
              'flex w-full min-w-0 items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm transition',
              file ? 'border-emerald-200 bg-emerald-50/60 text-gray-800' : 'border-dashed border-gray-300 bg-white text-gray-500 hover:border-[#F41703] hover:text-[#F41703]'
            )}
          >
            <span className={cx('flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg', file ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-500')}>
              <Icon name={file ? 'doc' : 'upload'} className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{file ? file.name : 'Click to choose the certificate file'}</span>
              <span className="block text-xs text-gray-400">{file ? `${fmtFileSize(file.size)} · Click to change` : 'PDF, JPG, PNG or WEBP, up to 10 MB'}</span>
            </span>
          </button>
        </div>
      </div>
      <div className="mt-4 flex flex-col-reverse gap-2 border-t border-gray-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-gray-400">
          {known ? `${known.desc} · ` : ''}{queued ? 'Uploaded when you click Create supplier. Stored privately.' : 'Stored privately.'}
        </p>
        <div className="flex gap-2 sm:justify-end">
          {canCancel && <Button variant="ghost" onClick={onCancel} disabled={saving}>Cancel</Button>}
          <Button icon={file ? 'upload' : 'check'} onClick={save} loading={saving}>
            {saving && file ? `Uploading… ${progress}%` : fixedName ? (queued ? 'Add file' : 'Upload certificate') : file ? (queued ? 'Add certification' : 'Save & upload') : 'Save certification'}
          </Button>
        </div>
      </div>
    </div>
  )
}

/* ---------- one listed certification ---------- */
const CertRow = ({ name, doc, queued, busy, canDelete, onView, onUpload, onReplace, onRemove }) => {
  const known = findCert(name)
  const m = doc ? (queued ? doc.meta : doc) : null
  const review = doc && !queued ? DOCUMENT_REVIEW[doc.reviewStatus] || DOCUMENT_REVIEW.pending : null
  const left = m ? daysLeft(m.expiryDate) : null
  const facts = m
    ? [m.documentNumber && `No. ${m.documentNumber}`, m.issuingAuthority && `Issued by ${m.issuingAuthority}`, m.expiryDate && `Valid until ${fmtDate(m.expiryDate)}`].filter(Boolean)
    : []
  return (
    <li className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className={cx('flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl', doc ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600')}>
          <Icon name={doc ? 'shield' : 'upload'} className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-gray-900">{name}</p>
            {!doc ? (
              <Badge className="bg-amber-50 text-amber-700">File missing</Badge>
            ) : queued ? (
              <Badge className="bg-blue-50 text-blue-700">Ready to upload</Badge>
            ) : (
              <Badge className={review.badge}>{review.label}</Badge>
            )}
            {left !== null && left < 0 && <Badge className="bg-red-50 text-red-700">Expired</Badge>}
            {left !== null && left >= 0 && left <= 60 && <Badge className="bg-amber-50 text-amber-700">Expires in {left} days</Badge>}
          </div>
          <p className="mt-0.5 truncate text-xs text-gray-500">{[known ? known.desc : 'Other certification', ...facts].join(' · ')}</p>
        </div>
      </div>
      <div className="flex flex-shrink-0 items-center gap-1 pl-[52px] sm:pl-0">
        {doc ? (
          <>
            {!queued && <Button variant="ghost" size="sm" icon="eye" onClick={onView}>View</Button>}
            {(queued || canDelete) && <Button variant="ghost" size="sm" icon="restore" onClick={onReplace} disabled={busy}>Replace</Button>}
          </>
        ) : (
          <Button variant="secondary" size="sm" icon="upload" onClick={onUpload} disabled={busy}>Upload file</Button>
        )}
        <Button variant="ghost" size="sm" icon="trash" onClick={onRemove} disabled={busy} aria-label={`Remove ${name}`} />
      </div>
    </li>
  )
}

/* ---------- the section ---------- */
const CompanyCertifications = ({ value = [], onChange, supplierId = null, queue = null, onQueueChange = null, canDelete = true }) => {
  const queued = typeof onQueueChange === 'function'
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(!queued && !!supplierId)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [uploadFor, setUploadFor] = useState(null)

  useEffect(() => {
    if (queued || !supplierId) return undefined
    let alive = true
    const pid = (d) => (d.product && typeof d.product === 'object' ? d.product._id : d.product)
    listDocuments(supplierId)
      .then((res) => alive && setDocs((res.data || []).filter((d) => !pid(d) && COMPANY_CERT_TYPES.includes(d.documentType))))
      .catch(() => alive && setDocs([]))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [supplierId, queued])

  const files = queued ? queue || [] : docs
  const titleOf = (d) => (queued ? d.meta.title : d.title)
  const docFor = (name) => files.find((d) => same(titleOf(d), name))
  const names = useMemo(() => {
    const list = [...value]
    files.forEach((d) => { if (!list.some((n) => same(n, titleOf(d)))) list.push(titleOf(d)) })
    return list
  }, [value, files]) // eslint-disable-line react-hooks/exhaustive-deps
  const uploaded = names.filter((n) => docFor(n)).length
  const showForm = adding || (!loading && names.length === 0)

  const storeFile = async (name, file, meta, onProgress) => {
    const body = docMeta(name, meta)
    if (queued) {
      onQueueChange([...(queue || []), { id: queueId(), file, meta: body }])
      return
    }
    const res = await uploadSupplierDocument(supplierId, file, body, onProgress)
    setDocs((list) => [res.data, ...list])
  }

  const addCert = async ({ name, file, meta }, onProgress) => {
    if (names.length >= MAX_CERTS) {
      toast(`You can list up to ${MAX_CERTS} certifications`, 'error')
      return false
    }
    const saved = findCert(name)?.name || name
    try {
      if (file) await storeFile(saved, file, meta, onProgress)
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
      return false
    }
    if (!value.some((v) => same(v, saved))) onChange([...value, saved])
    setAdding(false)
    toast(file ? (queued ? `${saved} added. The file uploads when you create the supplier.` : `${saved} added and uploaded`) : `${saved} added. Upload the certificate file when you have it.`)
    return true
  }

  const uploadMissing = async ({ name, file, meta }, onProgress) => {
    try {
      await storeFile(name, file, meta, onProgress)
      if (!value.some((v) => same(v, name))) onChange([...value, name])
      setUploadFor(null)
      toast(queued ? `${name} file added` : `${name} certificate uploaded`)
      return true
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
      return false
    }
  }

  const dropFile = async (doc) => {
    if (queued) {
      onQueueChange((queue || []).filter((q) => q.id !== doc.id))
      return true
    }
    setBusy(true)
    try {
      await deleteDocument(supplierId, doc._id)
      setDocs((list) => list.filter((d) => d._id !== doc._id))
      return true
    } catch (err) {
      toast(apiError(err, 'Could not remove the document'), 'error')
      return false
    } finally {
      setBusy(false)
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

  const replace = async (name) => {
    const doc = docFor(name)
    if (!doc || !window.confirm(`Remove the ${name} certificate file so you can upload a new one?`)) return
    if (await dropFile(doc)) setUploadFor(name)
  }

  const remove = async (name) => {
    const doc = docFor(name)
    if (!window.confirm(doc ? `Remove ${name} and its certificate file?` : `Remove ${name} from the certifications?`)) return
    if (doc && (queued || canDelete) && !(await dropFile(doc))) return
    if (uploadFor === name) setUploadFor(null)
    onChange(value.filter((v) => !same(v, name)))
  }

  if (loading) return <div className="h-32 animate-pulse rounded-xl bg-gray-50" />

  return (
    <div className="space-y-5">
      {names.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-gray-900">Certifications <span className="ml-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">{names.length}</span></p>
            <p className="text-xs text-gray-500">{uploaded} of {names.length} with a file</p>
          </div>
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {names.map((name) => (
              <React.Fragment key={name}>
                <CertRow
                  name={name}
                  doc={docFor(name)}
                  queued={queued}
                  busy={busy}
                  canDelete={canDelete}
                  onView={() => view(docFor(name))}
                  onUpload={() => { setUploadFor(name); setAdding(false) }}
                  onReplace={() => replace(name)}
                  onRemove={() => remove(name)}
                />
                {uploadFor === name && !docFor(name) && (
                  <li className="bg-gray-50/40 px-4 pb-4 pt-1">
                    <CertForm fixedName={name} queued={queued} onSave={uploadMissing} onCancel={() => setUploadFor(null)} />
                  </li>
                )}
              </React.Fragment>
            ))}
          </ul>
        </div>
      )}

      {showForm ? (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-900">{names.length ? 'Add another certification' : 'Add the first certification'}</p>
          <CertForm taken={names} queued={queued} onSave={addCert} onCancel={() => setAdding(false)} canCancel={names.length > 0} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => { setAdding(true); setUploadFor(null) }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 px-4 py-4 text-sm font-semibold text-gray-600 transition hover:border-[#F41703] hover:bg-red-50/40 hover:text-[#F41703]"
        >
          <Icon name="plus" className="h-4 w-4" />
          Add another certification
        </button>
      )}
    </div>
  )
}

export default CompanyCertifications
