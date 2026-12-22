import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import api from '../../../../../api/client'
import { useT } from '../../../../../i18n'
import { translateServer } from '../../../../../i18n/serverMessages'
import PdfViewer from './PdfViewer'
import './PdfLibrary.css'

/**
 * PDF Library: PDFs open inside the platform. Only the Super Administrator adds, renames, replaces or
 * deletes PDFs and decides which roles, departments or people may open each section. Protected
 * sections can be read but not downloaded.
 */

const ROLE_LABELS = {
  tech_admin: 'Technical Administrator',
  hr: 'Human Resources',
  finance: 'Finance',
  manager: 'Manager',
  employee: 'Employee',
}

function formatSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`
}

const errorText = (error, fallback) => error?.response?.data?.message || fallback

function Check({ id, label, hint, chosen, toggle }) {
  return (
    <label className="pdfl-check">
      <input type="checkbox" checked={chosen.has(id)} onChange={() => toggle(id)} />
      <span>{label}{hint && <small>{hint}</small>}</span>
    </label>
  )
}

function AccessEditor({ section, onClose, onSaved }) {
  const t = useT()
  const [options, setOptions] = useState(null)
  const [chosen, setChosen] = useState(() => new Set((section.access || []).map((rule) => `${rule.kind}:${rule.value}`)))
  const [filter, setFilter] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    api.get('/pdf-library/access-options')
      .then((response) => setOptions(response.data.data))
      .catch((error) => setNotice(errorText(error, 'Could not load roles and departments.')))
  }, [])

  const toggle = (key) => setChosen((current) => {
    const next = new Set(current)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  const save = async () => {
    const rules = [...chosen].map((key) => {
      const [kind, ...rest] = key.split(':')
      return { kind, value: rest.join(':') }
    })
    try {
      await api.put(`/pdf-library/sections/${section.section_id}/access`, { rules })
      onSaved()
    } catch (error) {
      setNotice(errorText(error, 'Could not save who can open this section.'))
    }
  }

  const people = (options?.users || []).filter((person) => person.name.toLowerCase().includes(filter.trim().toLowerCase()))
  const box = { chosen, toggle }

  return (
    <div className="pdfl-dialog-backdrop" onClick={onClose}>
      <div className="pdfl-dialog" role="dialog" aria-modal="true" aria-labelledby="pdfl-access-title" onClick={(event) => event.stopPropagation()}>
        <h3 id="pdfl-access-title">{t('Who can open “{name}”', { name: section.name })}</h3>
        <p className="pdfl-muted">{t('Tick the departments, roles or people who may open the PDFs in this section. Only you can change them.')}</p>
        {notice && <div className="cloud-notice">{translateServer(notice)}</div>}
        {!options ? <p className="pdfl-muted">{t('Loading…')}</p> : (
          <div className="pdfl-access-grid">
            <fieldset>
              <legend>{t('Departments')}</legend>
              {options.departments.length
                ? options.departments.map((dept) => <Check {...box} key={dept.id} id={`department:${dept.id}`} label={dept.name} />)
                : <p className="pdfl-muted">{t('No departments yet. HR adds them in ZYLAX Suite > People > Departments.')}</p>}
            </fieldset>
            <fieldset>
              <legend>{t('Roles')}</legend>
              {options.roles.map((role) => <Check {...box} key={role} id={`role:${role}`} label={t(ROLE_LABELS[role] || role)} />)}
            </fieldset>
            <fieldset>
              <legend>{t('People')}</legend>
              <input className="pdfl-input" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={t('Search people')} aria-label={t('Search people')} />
              <div className="pdfl-people">
                {people.map((person) => (
                  <Check {...box} key={person.id} id={`user:${person.id}`} label={person.name} hint={t(ROLE_LABELS[person.role] || person.role)} />
                ))}
              </div>
            </fieldset>
          </div>
        )}
        <div className="pdfl-dialog-actions">
          <span className="pdfl-muted">{chosen.size ? t('{n} selected', { n: chosen.size }) : t('Nobody selected: only you can open this section.')}</span>
          <button type="button" className="secondary-action" onClick={onClose}>{t('Cancel')}</button>
          <button type="button" className="primary-action" onClick={save} disabled={!options}>{t('Save')}</button>
        </div>
      </div>
    </div>
  )
}

function PdfLibrary() {
  const t = useT()
  const [sections, setSections] = useState([])
  const [documents, setDocuments] = useState([])
  const [canEdit, setCanEdit] = useState(false)
  const [selected, setSelected] = useState('')
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [viewing, setViewing] = useState(null)
  const [editingAccess, setEditingAccess] = useState(null)
  const [newSection, setNewSection] = useState({ name: '', protected: false })
  const [progress, setProgress] = useState('')
  const fileInput = useRef(null)
  const replaceInput = useRef(null)
  const replacing = useRef(null)

  const loadSections = useCallback(async () => {
    const response = await api.get('/pdf-library/sections')
    setSections(response.data.data || [])
    setCanEdit(Boolean(response.data.meta?.can_edit))
  }, [])

  const loadDocuments = useCallback(async () => {
    const params = {}
    if (selected) params.section_id = selected
    if (search.trim()) params.q = search.trim()
    const response = await api.get('/pdf-library/documents', { params })
    setDocuments(response.data.data || [])
  }, [selected, search])

  useEffect(() => {
    loadSections().catch((error) => setNotice(errorText(error, 'Could not load the PDF Library.')))
  }, [loadSections])

  useEffect(() => {
    setLoading(true)
    const timer = setTimeout(() => {
      loadDocuments()
        .catch((error) => setNotice(errorText(error, 'Could not load the PDFs.')))
        .finally(() => setLoading(false))
    }, search ? 250 : 0)
    return () => clearTimeout(timer)
  }, [loadDocuments, search])

  const refresh = () => Promise.all([loadSections(), loadDocuments()]).catch(() => {})
  const section = sections.find((item) => item.section_id === selected)

  const createSection = async (event) => {
    event.preventDefault()
    if (!newSection.name.trim()) return
    try {
      const response = await api.post('/pdf-library/sections', newSection)
      setNewSection({ name: '', protected: false })
      await loadSections()
      setSelected(response.data.data.section_id)
      setNotice('')
    } catch (error) {
      setNotice(errorText(error, 'Could not create the section.'))
    }
  }

  const editSection = async (changes) => {
    try {
      await api.patch(`/pdf-library/sections/${section.section_id}`, changes)
      await refresh()
    } catch (error) {
      setNotice(errorText(error, 'Could not save the section.'))
    }
  }

  const renameSection = () => {
    const name = window.prompt(t('Section name'), section.name)
    if (name && name.trim() && name.trim() !== section.name) editSection({ name: name.trim() })
  }

  const toggleProtected = () => {
    const message = section.protected
      ? t('Allow downloads in “{name}”? People who can open it will be able to download the PDFs.', { name: section.name })
      : t('Protect “{name}”? The PDFs can still be read here, but nobody except you can download them.', { name: section.name })
    if (window.confirm(message)) editSection({ protected: !section.protected })
  }

  const deleteSection = async () => {
    if (!window.confirm(t('Delete the section “{name}”?', { name: section.name }))) return
    try {
      await api.delete(`/pdf-library/sections/${section.section_id}`)
      setSelected('')
      await refresh()
    } catch (error) {
      setNotice(errorText(error, 'Could not delete the section.'))
    }
  }

  // Several PDFs at once, sent one by one so a large batch shows its progress and never times out.
  const uploadFiles = async (event) => {
    const files = [...(event.target.files || [])]
    event.target.value = ''
    if (!files.length || !section) return
    const failed = []
    for (let index = 0; index < files.length; index += 1) {
      setProgress(t('Uploading {n} of {total}…', { n: index + 1, total: files.length }))
      const form = new FormData()
      form.append('section_id', section.section_id)
      form.append('file', files[index])
      try {
        await api.post('/pdf-library/documents', form, { timeout: 0 })
      } catch (error) {
        failed.push(`${files[index].name}: ${translateServer(errorText(error, 'Upload failed.'))}`)
      }
    }
    setProgress('')
    setNotice(failed.length ? `${t('Some PDFs were not uploaded:')} ${failed.join(' · ')}` : '')
    await refresh()
  }

  const startReplace = (doc) => {
    replacing.current = doc
    replaceInput.current?.click()
  }

  const replaceFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    const doc = replacing.current
    if (!file || !doc) return
    const form = new FormData()
    form.append('file', file)
    setProgress(t('Uploading {n} of {total}…', { n: 1, total: 1 }))
    try {
      await api.put(`/pdf-library/documents/${doc.document_id}/file`, form, { timeout: 0 })
      setNotice('')
      await refresh()
    } catch (error) {
      setNotice(errorText(error, 'Could not replace the PDF.'))
    } finally {
      setProgress('')
    }
  }

  const renameDocument = async (doc) => {
    const title = window.prompt(t('PDF title'), doc.title)
    if (!title || !title.trim() || title.trim() === doc.title) return
    try {
      await api.patch(`/pdf-library/documents/${doc.document_id}`, { title: title.trim() })
      await loadDocuments()
    } catch (error) {
      setNotice(errorText(error, 'Could not rename the PDF.'))
    }
  }

  const moveDocument = async (doc, sectionId) => {
    if (!sectionId || sectionId === doc.section_id) return
    try {
      await api.patch(`/pdf-library/documents/${doc.document_id}`, { section_id: sectionId })
      await refresh()
    } catch (error) {
      setNotice(errorText(error, 'Could not move the PDF.'))
    }
  }

  const deleteDocument = async (doc) => {
    if (!window.confirm(t('Delete “{name}”? This cannot be undone.', { name: doc.title }))) return
    try {
      await api.delete(`/pdf-library/documents/${doc.document_id}`)
      await refresh()
    } catch (error) {
      setNotice(errorText(error, 'Could not delete the PDF.'))
    }
  }

  const accessSummary = useMemo(() => {
    if (!section?.access) return ''
    const counts = { department: 0, role: 0, user: 0 }
    section.access.forEach((rule) => { counts[rule.kind] += 1 })
    if (!section.access.length) return t('Only you can open this section.')
    return t('Open to {d} departments, {r} roles and {p} people.', { d: counts.department, r: counts.role, p: counts.user })
  }, [section, t])

  const total = sections.reduce((sum, item) => sum + item.documents, 0)

  return (
    <section className="feature-page pdfl-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('DOCUMENTS')}</div>
          <h1>{t('PDF Library')}</h1>
          <p>{t('Open and read company PDFs here, without downloading them.')}</p>
        </div>
      </div>

      <div className="feature-stats">
        <div className="stat-card">
          <div className="stat-top"><span>{t('PDFs')}</span><span className="stat-icon">▤</span></div>
          <strong>{total}</strong>
          <small>{canEdit ? t('In the whole library') : t('That you can open')}</small>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>{t('Sections')}</span><span className="stat-icon">▦</span></div>
          <strong>{sections.length}</strong>
          <small>{t('Groups of PDFs')}</small>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>{t('Protected')}</span><span className="stat-icon">🔒</span></div>
          <strong>{sections.filter((item) => item.protected).length}</strong>
          <small>{t('Read here only, no downloads')}</small>
        </div>
      </div>

      {notice && <div className="cloud-notice">{translateServer(notice)}</div>}

      <div className="pdfl-layout">
        <div className="feature-panel pdfl-sections">
          <div className="panel-heading"><div><h3>{t('Sections')}</h3></div></div>
          <button type="button" className={`pdfl-section-row ${selected === '' ? 'selected' : ''}`} onClick={() => setSelected('')}>
            <span className="list-item-icon">▤</span>
            <span className="list-item-copy"><strong>{t('All PDFs')}</strong><span>{total === 1 ? t('1 PDF') : t('{n} PDFs', { n: total })}</span></span>
          </button>
          {sections.map((item) => (
            <button type="button" key={item.section_id} className={`pdfl-section-row ${selected === item.section_id ? 'selected' : ''}`} onClick={() => setSelected(item.section_id)}>
              <span className="list-item-icon">{item.protected ? '🔒' : '▦'}</span>
              <span className="list-item-copy">
                <strong>{item.name}</strong>
                <span>{item.documents === 1 ? t('1 PDF') : t('{n} PDFs', { n: item.documents })}{item.protected ? ` · ${t('Protected')}` : ''}</span>
              </span>
            </button>
          ))}
          {!sections.length && !canEdit && (
            <p className="pdfl-muted pdfl-pad">{t('No sections have been shared with you yet.')}</p>
          )}
          {canEdit && (
            <form className="pdfl-new-section" onSubmit={createSection}>
              <input className="pdfl-input" value={newSection.name} onChange={(event) => setNewSection({ ...newSection, name: event.target.value })} placeholder={t('New section name')} aria-label={t('New section name')} maxLength={150} />
              <label className="pdfl-check">
                <input type="checkbox" checked={newSection.protected} onChange={(event) => setNewSection({ ...newSection, protected: event.target.checked })} />
                <span>{t('Protected (no downloads)')}</span>
              </label>
              <button type="submit" className="primary-action">{t('＋ New section')}</button>
            </form>
          )}
        </div>

        <div className="feature-panel pdfl-documents">
          <div className="panel-heading pdfl-doc-heading">
            <div>
              <h3>{section ? section.name : t('All PDFs')}</h3>
              <p>{section?.description || (section?.protected ? t('Read here only, no downloads') : t('Click a PDF to open it.'))}</p>
            </div>
            <input className="pdfl-input pdfl-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search PDFs by title')} aria-label={t('Search PDFs by title')} />
          </div>

          {canEdit && section && (
            <div className="pdfl-admin-bar">
              <span className="pdfl-muted">{accessSummary}</span>
              <div className="pdfl-admin-actions">
                <button type="button" className="primary-action" onClick={() => fileInput.current?.click()} disabled={Boolean(progress)}>{t('Upload PDFs')}</button>
                <button type="button" className="secondary-action" onClick={() => setEditingAccess(section)}>{t('Who can open')}</button>
                <button type="button" className="secondary-action" onClick={toggleProtected}>{section.protected ? t('Allow downloads') : t('Protect section')}</button>
                <button type="button" className="secondary-action" onClick={renameSection}>{t('Rename')}</button>
                <button type="button" className="secondary-action pdfl-danger" onClick={deleteSection}>{t('Delete section')}</button>
              </div>
              <input ref={fileInput} type="file" accept="application/pdf,.pdf" multiple hidden onChange={uploadFiles} />
            </div>
          )}
          {canEdit && !section && sections.length > 0 && (
            <p className="pdfl-muted pdfl-pad">{t('Choose a section to upload PDFs and decide who can open it.')}</p>
          )}
          <input ref={replaceInput} type="file" accept="application/pdf,.pdf" hidden onChange={replaceFile} />
          {progress && <p className="pdfl-progress">{progress}</p>}

          {loading ? (
            <p className="pdfl-muted pdfl-pad">{t('Loading…')}</p>
          ) : documents.length ? (
            <div className="feature-list">
              {documents.map((doc) => (
                <div className="pdfl-doc-row" key={doc.document_id}>
                  <button type="button" className="pdfl-doc-open" onClick={() => setViewing(doc)}>
                    <span className="list-item-icon">{doc.protected ? '🔒' : '▤'}</span>
                    <span className="list-item-copy">
                      <strong>{doc.title}</strong>
                      <span>{!section && `${doc.section_name} · `}{formatSize(Number(doc.size_bytes))} · {new Date(doc.updated_at).toLocaleDateString()}</span>
                    </span>
                  </button>
                  <div className="pdfl-doc-actions">
                    <button type="button" onClick={() => setViewing(doc)}>{t('Open PDF')}</button>
                    {canEdit && (
                      <>
                        <button type="button" onClick={() => renameDocument(doc)}>{t('Rename')}</button>
                        <button type="button" onClick={() => startReplace(doc)}>{t('Replace file')}</button>
                        <select value="" onChange={(event) => moveDocument(doc, event.target.value)} aria-label={t('Move to section')}>
                          <option value="">{t('Move to…')}</option>
                          {sections.filter((item) => item.section_id !== doc.section_id).map((item) => (
                            <option key={item.section_id} value={item.section_id}>{item.name}</option>
                          ))}
                        </select>
                        <button type="button" className="pdfl-danger" onClick={() => deleteDocument(doc)}>✕</button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="feature-empty-state">
              <div className="empty-icon">▤</div>
              <h3>{search ? t('No PDFs match your search') : t('No PDFs here yet')}</h3>
              <p>{canEdit ? t('Choose a section and use “Upload PDFs”. You can select many files at once.') : t('PDFs shared with you will appear here.')}</p>
            </div>
          )}
        </div>
      </div>

      {viewing && <PdfViewer document={viewing} onClose={() => setViewing(null)} />}
      {editingAccess && (
        <AccessEditor
          section={editingAccess}
          onClose={() => setEditingAccess(null)}
          onSaved={() => { setEditingAccess(null); loadSections() }}
        />
      )}
    </section>
  )
}

export default PdfLibrary
