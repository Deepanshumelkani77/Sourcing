import React, { useEffect, useMemo, useRef, useState } from 'react'
import { apiError, deleteSupplierDocument, getSupplierDocumentLink, listSupplierDocuments, uploadSupplierDocument } from '../../../services/supplierPortalApi'
import { DOCUMENT_REVIEW, fmtFileSize } from '../../../utils/supplierOptions'
import { Badge, Button, Field, ICONS, Icon, Input, Select, cx, toast } from './ui'
import { tx } from '../../../utils/portalText'

/*
 * Company certifications, chosen first and then described one by one.
 *   value / onChange: the certification names saved on the supplier (business.certifications)
 * Each chosen certification can carry its certificate file and details. Files are
 * uploaded straight away as private supplier documents for the team to review.
 */

// The catalogue suppliers choose from, grouped the way buyers think about them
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
// Company certificate files: everything that is not a business licence, brochure or product file
const COMPANY_CERT_TYPES = ['iso_certificate', 'factory_audit', 'export_licence', 'other']

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp'
const ALLOWED_EXT = ['pdf', 'jpg', 'jpeg', 'png', 'webp']
const MAX_SIZE = 10 * 1024 * 1024
const MAX_CERTS = 30
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '')
const daysLeft = (d) => (d ? Math.ceil((new Date(d) - new Date()) / 86400000) : null)

const OTHER = '__other'
const BLANK = { cert: '', otherName: '', documentNumber: '', issuingAuthority: '', issueDate: '', expiryDate: '' }

const openDoc = async (doc) => {
  const win = window.open('', '_blank')
  if (win) win.opener = null
  try {
    const res = await getSupplierDocumentLink(doc._id)
    if (win) win.location.href = res.data.url
    else window.location.href = res.data.url
  } catch (err) {
    win?.close()
    toast(apiError(err, 'Could not open the document'), 'error')
  }
}

/* ---------- the form: choose a certification, fill its details, attach the file ---------- */
const CertForm = ({ fixedName = null, taken = [], onSave, onCancel, canCancel = true }) => {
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
    if (!fixedName && taken.some((t) => same(t, name))) return toast(tx('{{name}} is already in your list', { name }), 'error')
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
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={choose} aria-label={tx('Choose certificate file')} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {fixedName ? (
          <div className="sm:col-span-2 lg:col-span-4">
            <p className="text-sm font-semibold text-gray-900">{tx('Upload the {{name}} certificate', { name: fixedName })}</p>
          </div>
        ) : (
          <>
            <Field label={tx('Certification')} required className={f.cert === OTHER ? 'lg:col-span-2' : 'sm:col-span-2 lg:col-span-4'}>
              <Select value={f.cert} onChange={(e) => set('cert', e.target.value)} placeholder={tx('Select a certification')} aria-label={tx('Certification')}>
                {CERT_GROUPS.map((g) => (
                  <optgroup key={g.key} label={tx(g.title)}>
                    {g.items.map((i) => {
                      const used = taken.some((t) => same(t, i.name))
                      return <option key={i.name} value={i.name} disabled={used}>{`${i.name} – ${tx(i.desc)}${used ? ` (${tx('added')})` : ''}`}</option>
                    })}
                  </optgroup>
                ))}
                <optgroup label={tx('Not listed')}>
                  <option value={OTHER}>{tx('Other certification…')}</option>
                </optgroup>
              </Select>
            </Field>
            {f.cert === OTHER && (
              <Field label={tx('Certification name')} required className="lg:col-span-2">
                <Input value={f.otherName} onChange={(e) => set('otherName', e.target.value)} placeholder={tx('e.g. GOTS, OEKO-TEX, KC')} maxLength={60} autoFocus />
              </Field>
            )}
          </>
        )}
        <Field label={tx('Certificate number')}>
          <Input value={f.documentNumber} onChange={(e) => set('documentNumber', e.target.value)} maxLength={80} placeholder={tx('As printed on the certificate')} />
        </Field>
        <Field label={tx('Issued by')}>
          <Input value={f.issuingAuthority} onChange={(e) => set('issuingAuthority', e.target.value)} maxLength={120} placeholder={tx('e.g. SGS, TÜV, BV')} />
        </Field>
        <Field label={tx('Issue date')}>
          <Input type="date" value={f.issueDate} onChange={(e) => set('issueDate', e.target.value)} />
        </Field>
        <Field label={tx('Valid until')}>
          <Input type="date" value={f.expiryDate} min={f.issueDate || undefined} onChange={(e) => set('expiryDate', e.target.value)} />
        </Field>
        <div className="sm:col-span-2 lg:col-span-4">
          <p className="mb-1.5 text-sm font-medium text-gray-700">{tx('Certificate file')}{fixedName && <span className="ml-0.5 text-[#F41703]">*</span>}</p>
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
              <Icon d={file ? ICONS.file : ICONS.upload} className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{file ? file.name : tx('Click to choose the certificate file')}</span>
              <span className="block text-xs text-gray-400">{file ? `${fmtFileSize(file.size)} · ${tx('Click to change')}` : tx('PDF, JPG, PNG or WEBP, up to 10 MB')}</span>
            </span>
          </button>
        </div>
      </div>
      <div className="mt-4 flex flex-col-reverse gap-2 border-t border-gray-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-gray-400">{known ? tx(known.desc) : ''}{known ? ' · ' : ''}{tx('Stored privately and reviewed by our team.')}</p>
        <div className="flex gap-2 sm:justify-end">
          {canCancel && <Button variant="ghost" onClick={onCancel} disabled={saving}>{tx('Cancel')}</Button>}
          <Button icon={file ? 'upload' : 'check'} onClick={save} loading={saving}>
            {saving && file ? tx('Uploading… {{n}}%', { n: progress }) : fixedName ? tx('Upload certificate') : file ? tx('Save & upload') : tx('Save certification')}
          </Button>
        </div>
      </div>
    </div>
  )
}

/* ---------- one saved certification ---------- */
const CertRow = ({ name, doc, busy, onUpload, onReplace, onRemove }) => {
  const known = findCert(name)
  const review = doc ? DOCUMENT_REVIEW[doc.reviewStatus] || DOCUMENT_REVIEW.pending : null
  const left = doc ? daysLeft(doc.expiryDate) : null
  const facts = doc
    ? [doc.documentNumber && tx('No. {{n}}', { n: doc.documentNumber }), doc.issuingAuthority && tx('Issued by {{name}}', { name: doc.issuingAuthority }), doc.expiryDate && tx('Valid until {{date}}', { date: fmtDate(doc.expiryDate) })].filter(Boolean)
    : []
  return (
    <li className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className={cx('flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-xs font-bold', doc ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600')}>
          <Icon d={doc ? ICONS.shield : ICONS.upload} className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-gray-900">{name}</p>
            {doc ? <Badge className={review.badge}>{tx(review.label)}</Badge> : <Badge className="bg-amber-50 text-amber-700 ring-amber-200">{tx('File missing')}</Badge>}
            {left !== null && left < 0 && <Badge className="bg-red-50 text-red-700 ring-red-200">{tx('Expired')}</Badge>}
            {left !== null && left >= 0 && left <= 60 && <Badge className="bg-amber-50 text-amber-700 ring-amber-200">{tx('Expires in {{n}} days', { n: left })}</Badge>}
          </div>
          <p className="mt-0.5 truncate text-xs text-gray-500">
            {[known ? tx(known.desc) : tx('Other certification'), ...facts].join(' · ')}
          </p>
        </div>
      </div>
      <div className="flex flex-shrink-0 items-center gap-1 pl-[52px] sm:pl-0">
        {doc ? (
          <>
            <Button variant="ghost" size="sm" icon="eye" onClick={() => openDoc(doc)}>{tx('View')}</Button>
            {doc.deletable && <Button variant="ghost" size="sm" icon="refresh" onClick={onReplace} disabled={busy}>{tx('Replace')}</Button>}
          </>
        ) : (
          <Button variant="secondary" size="sm" icon="upload" onClick={onUpload} disabled={busy}>{tx('Upload file')}</Button>
        )}
        <Button variant="ghost" size="sm" icon="trash" onClick={onRemove} disabled={busy} aria-label={tx('Remove {{name}}', { name })} />
      </div>
    </li>
  )
}

/* ---------- the page part ---------- */
const CompanyCertifications = ({ value = [], onChange, disabled = false }) => {
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [uploadFor, setUploadFor] = useState(null)

  useEffect(() => {
    let alive = true
    listSupplierDocuments()
      .then((res) => alive && setDocs((res.data || []).filter((d) => !d.product && COMPANY_CERT_TYPES.includes(d.documentType))))
      .catch(() => alive && setDocs([]))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [])

  const docFor = (name) => docs.find((d) => same(d.title, name))
  // Everything listed on the profile, plus certificate files uploaded before they were listed
  const names = useMemo(() => {
    const list = [...value]
    docs.forEach((d) => { if (!list.some((n) => same(n, d.title))) list.push(d.title) })
    return list
  }, [value, docs])
  const uploaded = names.filter((n) => docFor(n)).length
  const showForm = !disabled && (adding || (!loading && names.length === 0))

  const uploadDoc = async (name, file, meta, onProgress) => {
    const docType = findCert(name)?.docType || 'other'
    const res = await uploadSupplierDocument(file, {
      documentType: docType,
      ...(docType === 'other' ? { documentTypeOther: 'Company certification' } : {}),
      title: name,
      ...meta
    }, onProgress)
    setDocs((list) => [res.data, ...list])
  }

  const addCert = async ({ name, file, meta }, onProgress) => {
    if (names.length >= MAX_CERTS) {
      toast(tx('You can list up to {{n}} certifications', { n: MAX_CERTS }), 'error')
      return false
    }
    const saved = findCert(name)?.name || name
    try {
      if (file) await uploadDoc(saved, file, meta, onProgress)
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
      return false
    }
    if (!value.some((v) => same(v, saved))) onChange([...value, saved])
    setAdding(false)
    toast(file ? tx('{{name}} added and uploaded. Our team will review it.', { name: saved }) : tx('{{name}} added. Upload the certificate file when you have it.', { name: saved }))
    return true
  }

  const uploadMissing = async ({ name, file, meta }, onProgress) => {
    try {
      await uploadDoc(name, file, meta, onProgress)
      if (!value.some((v) => same(v, name))) onChange([...value, name])
      setUploadFor(null)
      toast(tx('{{name}} certificate uploaded. Our team will review it.', { name }))
      return true
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
      return false
    }
  }

  const deleteDoc = async (doc) => {
    setBusy(true)
    try {
      await deleteSupplierDocument(doc._id)
      setDocs((list) => list.filter((d) => d._id !== doc._id))
      return true
    } catch (err) {
      toast(apiError(err, 'Could not remove the document'), 'error')
      return false
    } finally {
      setBusy(false)
    }
  }

  const replace = async (name) => {
    const doc = docFor(name)
    if (!doc || !window.confirm(tx('Remove the uploaded {{name}} certificate so you can upload a new one?', { name }))) return
    if (await deleteDoc(doc)) setUploadFor(name)
  }

  const remove = async (name) => {
    const doc = docFor(name)
    if (!window.confirm(tx(doc ? 'Remove {{name}} and its uploaded certificate?' : 'Remove {{name}} from your certifications?', { name }))) return
    if (doc && doc.deletable && !(await deleteDoc(doc))) return
    if (uploadFor === name) setUploadFor(null)
    onChange(value.filter((v) => !same(v, name)))
  }

  if (loading) return <div className="h-32 animate-pulse rounded-xl bg-gray-50" />

  return (
    <div className="space-y-5">
      {names.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-gray-900">{tx('Your certifications')} <span className="ml-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">{names.length}</span></p>
            <p className="text-xs text-gray-500">{tx('{{done}} of {{total}} uploaded', { done: uploaded, total: names.length })}</p>
          </div>
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {names.map((name) => (
              <React.Fragment key={name}>
                <CertRow
                  name={name}
                  doc={docFor(name)}
                  busy={busy || disabled}
                  onUpload={() => { setUploadFor(name); setAdding(false) }}
                  onReplace={() => replace(name)}
                  onRemove={() => remove(name)}
                />
                {uploadFor === name && !docFor(name) && (
                  <li className="bg-gray-50/40 px-4 pb-4 pt-1">
                    <CertForm fixedName={name} onSave={uploadMissing} onCancel={() => setUploadFor(null)} />
                  </li>
                )}
              </React.Fragment>
            ))}
          </ul>
        </div>
      )}

      {showForm ? (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-900">{names.length ? tx('Add another certification') : tx('Add your first certification')}</p>
          <CertForm taken={names} onSave={addCert} onCancel={() => setAdding(false)} canCancel={names.length > 0} />
        </div>
      ) : (
        !disabled && (
          <button
            type="button"
            onClick={() => { setAdding(true); setUploadFor(null) }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 px-4 py-4 text-sm font-semibold text-gray-600 transition hover:border-[#F41703] hover:bg-red-50/40 hover:text-[#F41703]"
          >
            <Icon d={ICONS.plus} className="h-4 w-4" strokeWidth={2.2} />
            {tx('Add another certification')}
          </button>
        )
      )}
    </div>
  )
}

export default CompanyCertifications
