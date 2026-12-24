import React, { useEffect, useMemo, useState } from 'react'
import { getAllBlogs, createBlog, updateBlog, deleteBlog } from '../services/blogApi'
import { uploadImage } from '../services/uploadApi'
import RichTextEditor from '../components/RichTextEditor'
import { useAuth } from '../context/AuthProvider'
import { can } from '../utils/permissions'
import {
  BRAND, CONTROL, LABEL, Icon, Modal, ConfirmDialog, Button, IconButton, StatusPill,
  PageHeader, EmptyState, ErrorBanner, useNotice, formatDate
} from '../components/ops/OpsUI'

const CATEGORIES = [
  'Machinery Sourcing',
  'Manufacturing',
  'Logistics',
  'Quality Control',
  'Industry Insights',
  'Case Studies',
  'Global Sourcing'
]

const STATUSES = [
  { value: 'published', label: 'Published', tone: 'done', hint: 'Live on the website' },
  { value: 'draft', label: 'Draft', tone: 'warn', hint: 'Only visible to admins' },
  { value: 'archived', label: 'Archived', tone: 'neutral', hint: 'Hidden, kept for records' }
]
const STATUS_MAP = Object.fromEntries(STATUSES.map(s => [s.value, s]))

const EMPTY_FORM = {
  title: '',
  slug: '',
  excerpt: '',
  content: '',
  category: 'Machinery Sourcing',
  tags: '',
  coverImage: '',
  coverImageAlt: '',
  status: 'draft',
  isFeatured: false,
  seoTitle: '',
  seoDescription: '',
  focusKeyword: '',
  canonicalUrl: '',
  ogImage: ''
}

const generateSlug = (title) => title
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/(^-|-$)/g, '')
  .substring(0, 100)

const plainText = (html) => (html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

const FormSection = ({ title, icon, text, children, aside }) => (
  <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
    <div className="mb-4 flex items-start gap-2.5">
      <span className="mt-0.5 text-[#F41703]"><Icon name={icon} /></span>
      <div className="flex-1">
        <h3 className="text-sm font-bold text-gray-900">{title}</h3>
        {text && <p className="text-xs text-gray-500">{text}</p>}
      </div>
      {aside}
    </div>
    {children}
  </section>
)

const CharCount = ({ value, max }) => {
  const n = (value || '').length
  return <span className={`text-[11px] font-medium ${n > max * 0.9 ? 'text-amber-600' : 'text-gray-400'}`}>{n}/{max}</span>
}

const ImageField = ({ label, required, value, onChange, onUpload, uploading, height = 'h-44', alt }) => (
  <div>
    <label className={LABEL}>{label}{required && ' *'}</label>
    {value ? (
      <div className={`group relative overflow-hidden rounded-xl border border-gray-200 bg-gray-50 ${height}`}>
        <img src={value} alt={alt || 'Preview'} className="h-full w-full object-cover" />
        <div className="absolute inset-0 flex items-center justify-center gap-2 bg-gray-900/0 opacity-0 transition group-hover:bg-gray-900/30 group-hover:opacity-100">
          <label className="cursor-pointer rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 shadow">
            Replace
            <input type="file" accept="image/*" className="hidden" onChange={(e) => { onUpload(e.target.files[0]); e.target.value = '' }} />
          </label>
          <button type="button" onClick={() => onChange('')} className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-red-600 shadow">Remove</button>
        </div>
        {uploading && <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-sm font-semibold text-gray-700">Uploading…</div>}
      </div>
    ) : (
      <label className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/70 text-center transition hover:border-[#F41703]/50 hover:bg-red-50/40 ${height}`}>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#F41703] shadow-sm"><Icon name={uploading ? 'refresh' : 'upload'} className={`h-5 w-5 ${uploading ? 'animate-spin' : ''}`} /></span>
        <span className="mt-2 text-sm font-semibold text-gray-700">{uploading ? 'Uploading…' : 'Click to upload an image'}</span>
        <span className="text-xs text-gray-400">JPG, PNG or WebP</span>
        <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => { onUpload(e.target.files[0]); e.target.value = '' }} />
      </label>
    )}
    <input type="text" value={value} onChange={(e) => onChange(e.target.value)} className={`${CONTROL} mt-2`} placeholder="…or paste an image URL" />
  </div>
)

const GridSkeleton = () => (
  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
    {Array.from({ length: 6 }).map((_, i) => (
      <div key={i} className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="h-44 animate-pulse bg-gray-100" />
        <div className="space-y-2 p-5">
          <div className="h-3 w-1/3 animate-pulse rounded bg-gray-100" />
          <div className="h-4 w-4/5 animate-pulse rounded bg-gray-100" />
          <div className="h-3 w-full animate-pulse rounded bg-gray-100" />
        </div>
      </div>
    ))}
  </div>
)

const AdminBlogs = () => {
  const { user } = useAuth()
  const perm = (m, a = 'view') => can(user, m, a)
  const [notify, noticeNode] = useNotice()
  const [blogs, setBlogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingBlog, setEditingBlog] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [busyId, setBusyId] = useState('')

  useEffect(() => {
    fetchBlogs()
  }, [])

  // All blogs are loaded once and filtered here, so the counts always reflect every status.
  const fetchBlogs = async () => {
    try {
      setLoading(true)
      const result = await getAllBlogs()
      if (result.success) {
        setBlogs(result.blogs || [])
        setError('')
      } else {
        setError(result.message || 'Failed to load blogs')
      }
    } catch (err) {
      console.error('Error fetching blogs:', err)
      setError('Failed to load blogs')
    } finally {
      setLoading(false)
    }
  }

  const counts = useMemo(() => {
    const c = { all: blogs.length, published: 0, draft: 0, archived: 0, featured: 0 }
    blogs.forEach(b => {
      if (c[b.status] !== undefined) c[b.status] += 1
      if (b.isFeatured) c.featured += 1
    })
    return c
  }, [blogs])

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return blogs.filter(b => {
      if (statusFilter === 'featured' ? !b.isFeatured : statusFilter && b.status !== statusFilter) return false
      if (categoryFilter && b.category !== categoryFilter) return false
      if (!q) return true
      return [b.title, b.excerpt, b.category, ...(b.tags || [])].some(v => (v || '').toLowerCase().includes(q))
    })
  }, [blogs, statusFilter, categoryFilter, searchTerm])

  const hasFilters = statusFilter || categoryFilter || searchTerm.trim()
  const clearFilters = () => { setSearchTerm(''); setStatusFilter(''); setCategoryFilter('') }

  const handleTitleChange = (e) => {
    const newTitle = e.target.value
    setFormError('')
    setFormData(prev => ({ ...prev, title: newTitle, slug: generateSlug(newTitle) }))
  }

  const resetForm = () => {
    setFormData(EMPTY_FORM)
    setEditingBlog(null)
    setFormError('')
  }

  const openCreate = () => {
    resetForm()
    setShowCreateModal(true)
  }

  const closeModal = () => {
    if (saving) return
    setShowCreateModal(false)
    resetForm()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const missing = []
    if (!formData.title.trim()) missing.push('title')
    if (!formData.slug.trim()) missing.push('URL slug')
    if (!formData.excerpt.trim()) missing.push('excerpt')
    if (!plainText(formData.content)) missing.push('content')
    if (!formData.coverImage.trim()) missing.push('cover image')
    if (missing.length) {
      setFormError(`Please add the ${missing.join(', ')}.`)
      return
    }
    setFormError('')

    const blogData = {
      ...formData,
      tags: formData.tags.split(',').map(tag => tag.trim()).filter(tag => tag),
      thumbnailImage: '' // Always send empty string for thumbnailImage
    }

    setSaving(true)
    try {
      const result = editingBlog ? await updateBlog(editingBlog._id, blogData) : await createBlog(blogData)
      if (result.success) {
        notify(editingBlog ? 'Blog updated' : 'Blog created')
        setShowCreateModal(false)
        resetForm()
        fetchBlogs()
      } else {
        setFormError(result.message || `Failed to ${editingBlog ? 'update' : 'create'} blog`)
      }
    } catch (err) {
      console.error('Error saving blog:', err)
      setFormError('Failed to save blog')
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (blog) => {
    setEditingBlog(blog)
    setFormData({
      title: blog.title || '',
      slug: blog.slug || '',
      excerpt: blog.excerpt || '',
      content: blog.content || '',
      category: blog.category || 'Machinery Sourcing',
      tags: (blog.tags || []).join(', '),
      coverImage: blog.coverImage || '',
      coverImageAlt: blog.coverImageAlt || '',
      status: blog.status || 'draft',
      isFeatured: !!blog.isFeatured,
      seoTitle: blog.seoTitle || '',
      seoDescription: blog.seoDescription || '',
      focusKeyword: blog.focusKeyword || '',
      canonicalUrl: blog.canonicalUrl || '',
      ogImage: blog.ogImage || ''
    })
    setFormError('')
    setShowCreateModal(true)
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const result = await deleteBlog(deleteTarget._id)
      if (result.success) {
        setBlogs(prev => prev.filter(b => b._id !== deleteTarget._id))
        notify(`“${deleteTarget.title}” was deleted`)
        setDeleteTarget(null)
      } else {
        notify(result.message || 'Failed to delete blog', 'error')
      }
    } catch (err) {
      console.error('Error deleting blog:', err)
      notify('Failed to delete blog', 'error')
    } finally {
      setDeleting(false)
    }
  }

  // Quick actions from the card: publish / unpublish and featured toggle.
  const quickUpdate = async (blog, changes, message) => {
    setBusyId(blog._id)
    try {
      const payload = { ...changes }
      if (blog.publishedAt) payload.publishedAt = blog.publishedAt
      const result = await updateBlog(blog._id, payload)
      if (result.success) {
        setBlogs(prev => prev.map(b => b._id === blog._id ? (result.blog || { ...b, ...changes }) : b))
        notify(message)
      } else {
        notify(result.message || 'Failed to update blog', 'error')
      }
    } catch (err) {
      notify('Failed to update blog', 'error')
    } finally {
      setBusyId('')
    }
  }

  const handleImageUpload = async (field, file) => {
    if (!file) return
    setUploading(field)
    try {
      const result = await uploadImage(file)
      if (result.success) {
        setFormData(prev => ({ ...prev, [field]: result.imageUrl }))
        notify('Image uploaded')
      } else {
        notify(result.message || 'Failed to upload image', 'error')
      }
    } catch (err) {
      console.error('Error uploading image:', err)
      notify('Failed to upload image', 'error')
    } finally {
      setUploading('')
    }
  }

  const set = (key) => (e) => { setFormError(''); setFormData(prev => ({ ...prev, [key]: e.target.value })) }

  const subtitle = loading ? 'Loading articles…' : (
    <span>
      <b className="text-gray-800">{counts.published}</b> published
      <span className="mx-1.5 text-gray-300">·</span>{counts.draft} draft{counts.draft === 1 ? '' : 's'}
      <span className="mx-1.5 text-gray-300">·</span>{counts.archived} archived
      {counts.featured > 0 && <><span className="mx-1.5 text-gray-300">·</span><span className="font-semibold text-orange-600">{counts.featured} featured</span></>}
    </span>
  )

  const tabs = [
    { value: '', label: 'All', count: counts.all },
    ...STATUSES.map(s => ({ value: s.value, label: s.label, count: counts[s.value] })),
    { value: 'featured', label: 'Featured', count: counts.featured }
  ]

  const previewTitle = formData.seoTitle || formData.title || 'Your blog title'
  const previewDesc = formData.seoDescription || formData.excerpt || 'Your meta description will appear here in search results.'
  const wordCount = plainText(formData.content).split(' ').filter(Boolean).length

  return (
    <div className="space-y-5">
      <PageHeader
        title="Blogs"
        subtitle={subtitle}
        actions={perm('blogs', 'create') && <Button icon="plus" onClick={openCreate}>Write new blog</Button>}
      />

      {/* Toolbar */}
      <div className="rounded-2xl border border-gray-100 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-xl bg-gray-100/80 p-1">
            {tabs.map(t => {
              const active = statusFilter === t.value
              return (
                <button key={t.label} type="button" onClick={() => setStatusFilter(t.value)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${active ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>
                  {t.value === 'featured' && <Icon name="star" className="h-3.5 w-3.5" />}
                  {t.label}
                  <span className={`rounded-full px-1.5 text-[11px] ${active ? `${BRAND} text-white` : 'bg-white text-gray-500'}`}>{t.count}</span>
                </button>
              )
            })}
          </div>
          <div className="relative min-w-[220px] flex-1">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400"><Icon name="search" /></span>
            <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search title, excerpt, tag…" className={`${CONTROL} h-10 pl-9`} />
          </div>
          <div className="w-52">
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${CONTROL} h-10`} aria-label="Category">
              <option value="">All categories</option>
              {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </div>
        </div>
        {hasFilters && !loading && (
          <div className="mt-2 flex items-center justify-between px-1 text-xs text-gray-500">
            <span>Showing {filtered.length} of {blogs.length} blogs</span>
            <button type="button" onClick={clearFilters} className="font-semibold text-[#F41703] hover:underline">Clear filters</button>
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchBlogs} />}

      {loading ? <GridSkeleton /> : filtered.length === 0 ? (
        <div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
          {blogs.length === 0 ? (
            <EmptyState icon="doc" title="No blogs yet" text="Write your first article to share sourcing insights with your visitors.">
              {perm('blogs', 'create') && <Button icon="plus" onClick={openCreate}>Write new blog</Button>}
            </EmptyState>
          ) : (
            <EmptyState icon="search" title="No blogs match your filters" text="Try a different search or clear the filters.">
              <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
            </EmptyState>
          )}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map(blog => {
            const st = STATUS_MAP[blog.status] || STATUS_MAP.draft
            const author = [blog.author?.firstName, blog.author?.lastName].filter(Boolean).join(' ')
            const busy = busyId === blog._id
            return (
              <article key={blog._id}
                className={`group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/10 ${blog.status === 'archived' ? 'border-dashed border-gray-200' : 'border-gray-200/80'}`}>
                <div className="relative h-44 overflow-hidden bg-gradient-to-br from-gray-50 to-gray-100">
                  {blog.coverImage ? (
                    <img src={blog.coverImage} alt={blog.coverImageAlt || blog.title} loading="lazy"
                      className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${blog.status === 'archived' ? 'grayscale' : ''}`} />
                  ) : (
                    <div className="flex h-full items-center justify-center text-gray-300"><Icon name="image" className="h-10 w-10" /></div>
                  )}
                  <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
                    <span className="rounded-full bg-white/95 shadow-sm"><StatusPill label={st.label} tone={st.tone} /></span>
                    {blog.isFeatured && (
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-white shadow ${BRAND}`}>
                        <Icon name="star" className="h-3 w-3" />Featured
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold uppercase tracking-wide text-[#F41703]">{blog.category}</span>
                    {blog.readingTime ? <><span className="text-gray-300">•</span><span className="text-gray-500">{blog.readingTime} min read</span></> : null}
                  </div>
                  <h3 className="mt-1.5 line-clamp-2 text-base font-bold leading-snug text-gray-900" title={blog.title}>{blog.title}</h3>
                  {blog.excerpt && <p className="mt-1.5 line-clamp-2 text-sm text-gray-600">{blog.excerpt}</p>}

                  {blog.tags?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {blog.tags.slice(0, 3).map((t, i) => <span key={i} className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">#{t}</span>)}
                      {blog.tags.length > 3 && <span className="text-[11px] font-medium text-gray-400">+{blog.tags.length - 3}</span>}
                    </div>
                  )}

                  <div className="mt-auto pt-4">
                    <div className="flex items-center gap-2 border-t border-gray-100 pt-3">
                      <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${BRAND}`}>
                        {(author || 'A').split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1 leading-tight">
                        <p className="truncate text-xs font-semibold text-gray-800">{author || 'Admin'}</p>
                        <p className="text-[11px] text-gray-400">
                          {blog.status === 'published' && blog.publishedAt ? `Published ${formatDate(blog.publishedAt)}` : `Created ${formatDate(blog.createdAt)}`}
                        </p>
                      </div>
                      {perm('blogs', 'edit') && (
                        <>
                          <IconButton icon="star" label={blog.isFeatured ? 'Remove from featured' : 'Mark as featured'} disabled={busy}
                            onClick={() => quickUpdate(blog, { isFeatured: !blog.isFeatured }, blog.isFeatured ? 'Removed from featured' : 'Marked as featured')} />
                          <IconButton icon="edit" label={`Edit ${blog.title}`} onClick={() => handleEdit(blog)} />
                        </>
                      )}
                      {perm('blogs', 'delete') && <IconButton icon="trash" tone="danger" label={`Delete ${blog.title}`} onClick={() => setDeleteTarget(blog)} />}
                    </div>
                    {perm('blogs', 'edit') && blog.status !== 'archived' && (
                      <button type="button" disabled={busy}
                        onClick={() => quickUpdate(blog, { status: blog.status === 'published' ? 'draft' : 'published' }, blog.status === 'published' ? `“${blog.title}” moved to drafts` : `“${blog.title}” is now live`)}
                        className={`mt-3 w-full rounded-lg py-2 text-xs font-semibold transition disabled:opacity-60 ${blog.status === 'published' ? 'border border-gray-200 text-gray-600 hover:bg-gray-50' : `${BRAND} text-white shadow-sm hover:shadow-md`}`}>
                        {busy ? 'Saving…' : blog.status === 'published' ? 'Unpublish (move to draft)' : 'Publish now'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {showCreateModal && (
        <Modal
          title={editingBlog ? 'Edit blog' : 'Write a new blog'}
          subtitle={editingBlog ? editingBlog.title : 'Your name is set as the author when you save'}
          icon="doc"
          size="max-w-6xl"
          closeOnBackdrop={false}
          onClose={closeModal}
          footer={
            <>
              {formError && <span className="mr-auto flex items-center gap-1.5 self-center text-sm font-medium text-red-600"><Icon name="alert" />{formError}</span>}
              <Button variant="secondary" onClick={closeModal} disabled={saving}>Cancel</Button>
              <Button type="submit" form="blog-form" icon={saving ? undefined : 'check'} disabled={saving || !!uploading}>
                {saving ? 'Saving…' : editingBlog ? 'Update blog' : 'Create blog'}
              </Button>
            </>
          }
        >
          <form id="blog-form" onSubmit={handleSubmit} noValidate className="grid gap-4 bg-gray-50/70 p-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* Main column */}
            <div className="min-w-0 space-y-4">
              <FormSection title="Article" icon="doc" text="Title, link and summary">
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between"><label className={LABEL}>Title *</label><CharCount value={formData.title} max={200} /></div>
                    <input type="text" value={formData.title} onChange={handleTitleChange} maxLength={200} className={`${CONTROL} text-base font-semibold`} placeholder="Enter blog title" />
                  </div>
                  <div>
                    <label className={LABEL}>URL slug *</label>
                    <div className="flex items-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50 focus-within:border-[#F41703] focus-within:ring-2 focus-within:ring-[#F41703]/15">
                      <span className="whitespace-nowrap pl-3 text-sm text-gray-400">/blog/</span>
                      <input type="text" value={formData.slug}
                        onChange={(e) => setFormData(prev => ({ ...prev, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') }))}
                        className="w-full bg-transparent px-1 py-2 text-sm text-gray-800 outline-none" placeholder="blog-title-slug" />
                    </div>
                    <p className="mt-1 text-[11px] text-gray-400">Generated from the title. You can edit it if needed.</p>
                  </div>
                  <div>
                    <div className="flex items-center justify-between"><label className={LABEL}>Excerpt *</label><CharCount value={formData.excerpt} max={350} /></div>
                    <textarea value={formData.excerpt} onChange={set('excerpt')} rows={3} maxLength={350} className={CONTROL} placeholder="A short summary shown on the blog list" />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={LABEL}>Category *</label>
                      <select value={formData.category} onChange={set('category')} className={CONTROL}>
                        {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={LABEL}>Tags</label>
                      <input type="text" value={formData.tags} onChange={set('tags')} className={CONTROL} placeholder="tag1, tag2, tag3" />
                    </div>
                  </div>
                  {formData.tags.trim() && (
                    <div className="flex flex-wrap gap-1.5">
                      {formData.tags.split(',').map(t => t.trim()).filter(Boolean).map((t, i) => (
                        <span key={i} className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-700 ring-1 ring-orange-100">#{t}</span>
                      ))}
                    </div>
                  )}
                </div>
              </FormSection>

              <FormSection title="Content *" icon="note" text="Use the toolbar to format headings, lists, links and images"
                aside={<span className="text-[11px] font-medium text-gray-400">{wordCount} words · ~{Math.max(1, Math.ceil(wordCount / 200))} min read</span>}>
                <RichTextEditor
                  value={formData.content}
                  onChange={(value) => setFormData(prev => ({ ...prev, content: value }))}
                  placeholder="Write your article here. Use the toolbar to format your content."
                />
              </FormSection>
            </div>

            {/* Sidebar */}
            <div className="min-w-0 space-y-4">
              <FormSection title="Publishing" icon="globe">
                <div className="space-y-2">
                  {STATUSES.map(s => {
                    const active = formData.status === s.value
                    return (
                      <button key={s.value} type="button" onClick={() => setFormData(prev => ({ ...prev, status: s.value }))}
                        className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${active ? 'border-[#F41703] bg-red-50/60 ring-2 ring-[#F41703]/15' : 'border-gray-200 bg-white hover:border-gray-300'}`}>
                        <span className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border-2 ${active ? 'border-[#F41703]' : 'border-gray-300'}`}>
                          {active && <span className="h-2 w-2 rounded-full bg-[#F41703]" />}
                        </span>
                        <span className="flex-1">
                          <span className="block text-sm font-semibold text-gray-800">{s.label}</span>
                          <span className="block text-[11px] text-gray-500">{s.hint}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
                <label className="mt-4 flex cursor-pointer items-center justify-between rounded-xl border border-gray-200 bg-white p-3">
                  <span>
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-800"><Icon name="star" className="h-4 w-4 text-orange-500" />Featured blog</span>
                    <span className="block text-[11px] text-gray-500">Highlighted at the top of the blog page</span>
                  </span>
                  <input type="checkbox" checked={formData.isFeatured} onChange={(e) => setFormData(prev => ({ ...prev, isFeatured: e.target.checked }))} className="peer sr-only" />
                  <span className="relative h-6 w-11 flex-shrink-0 rounded-full bg-gray-200 transition after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:bg-[#F41703] peer-checked:after:translate-x-5" />
                </label>
              </FormSection>

              <FormSection title="Cover image" icon="image">
                <ImageField label="Cover image" required value={formData.coverImage} alt={formData.coverImageAlt}
                  onChange={(v) => setFormData(prev => ({ ...prev, coverImage: v }))}
                  onUpload={(f) => handleImageUpload('coverImage', f)} uploading={uploading === 'coverImage'} />
                <div className="mt-3">
                  <label className={LABEL}>Alt text</label>
                  <input type="text" value={formData.coverImageAlt} onChange={set('coverImageAlt')} className={CONTROL} placeholder="Describe the image for accessibility" />
                </div>
              </FormSection>

              <FormSection title="SEO" icon="search" text="How this article appears on Google">
                <div className="mb-4 rounded-xl border border-gray-100 bg-gray-50 p-3">
                  <p className="truncate text-[11px] text-emerald-700">yourdomain.com › blog › {formData.slug || 'slug'}</p>
                  <p className="mt-0.5 line-clamp-1 text-sm font-semibold text-blue-700">{previewTitle}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-gray-600">{previewDesc}</p>
                </div>
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between"><label className={LABEL}>SEO title</label><CharCount value={formData.seoTitle} max={70} /></div>
                    <input type="text" value={formData.seoTitle} onChange={set('seoTitle')} maxLength={70} className={CONTROL} placeholder="SEO optimised title" />
                  </div>
                  <div>
                    <div className="flex items-center justify-between"><label className={LABEL}>Meta description</label><CharCount value={formData.seoDescription} max={170} /></div>
                    <textarea value={formData.seoDescription} onChange={set('seoDescription')} rows={3} maxLength={170} className={CONTROL} placeholder="Meta description for search engines" />
                  </div>
                  <div>
                    <label className={LABEL}>Focus keyword</label>
                    <input type="text" value={formData.focusKeyword} onChange={set('focusKeyword')} className={CONTROL} placeholder="Primary keyword" />
                  </div>
                  <div>
                    <label className={LABEL}>Canonical URL</label>
                    <input type="text" value={formData.canonicalUrl} onChange={set('canonicalUrl')} className={CONTROL} placeholder="https://yourdomain.com/blog/slug" />
                  </div>
                  <ImageField label="Social share image (OG)" value={formData.ogImage} height="h-28"
                    onChange={(v) => setFormData(prev => ({ ...prev, ogImage: v }))}
                    onUpload={(f) => handleImageUpload('ogImage', f)} uploading={uploading === 'ogImage'} />
                </div>
              </FormSection>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete this blog?"
          message={`“${deleteTarget.title}” will be removed from the admin and the website.`}
          hint="Tip: archive it instead if you may need it later."
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {noticeNode}
    </div>
  )
}

export default AdminBlogs
