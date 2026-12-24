import { useCallback, useEffect, useState } from 'react'
import api from '../../../../api/client'
import { dateLocale, useT } from '../../../../i18n'
import { translateServer } from '../../../../i18n/serverMessages'
import { noticeClass, ok } from '../../../../utils/notice'
import './Portfolio.css'

/**
 * Commercial portfolio (client request, 24 Dec 2026): every product and service in one catalogue for the
 * sellers, searchable by name and filtered by category, with price and features at a glance. Each item has
 * "How to sell this product/service": sales arguments, the needs it solves and frequent questions.
 * Managers and administrators write the guide; products themselves are added in Commercial → Product Catalog.
 */

const KINDS = [['', 'All'], ['PRODUCT', 'Products'], ['SERVICE', 'Services']]
const euro = (value) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' }).format(Number(value || 0))
const lines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean)
const howToSell = (item) => (item.kind === 'SERVICE' ? 'How to sell this service' : 'How to sell this product')

function Price({ item, t }) {
  return (
    <div className="pf-price">
      <strong>{euro(item.unit_price_eur)}</strong>
      <small>{t('+ VAT {rate}% = {total}', { rate: item.tax_rate, total: euro(item.price_with_tax_eur) })}</small>
    </div>
  )
}

function Stock({ item, t }) {
  if (item.kind === 'SERVICE') return null
  if (item.stock_qty > 0) return <span className={`pf-stock${item.stock_qty <= 5 ? ' is-low' : ''}`}>{t('{count} in stock', { count: item.stock_qty })}</span>
  return <span className="pf-stock is-out">{t('Out of stock')}</span>
}

function GuideEditor({ item, onSaved, onCancel, t }) {
  const [form, setForm] = useState({
    selling_points: item.guide.selling_points.join('\n'),
    needs_solved: item.guide.needs_solved.join('\n'),
    faqs: item.guide.faqs.length ? item.guide.faqs : [{ question: '', answer: '' }],
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const setFaq = (index, key, value) => setForm({ ...form, faqs: form.faqs.map((faq, i) => (i === index ? { ...faq, [key]: value } : faq)) })

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await api.put(`/portfolio/${item.product_id}/guide`, {
        selling_points: lines(form.selling_points),
        needs_solved: lines(form.needs_solved),
        faqs: form.faqs.filter((faq) => faq.question.trim() || faq.answer.trim()),
      })
      onSaved(response.data.data)
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save the sales guide.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="pf-editor" onSubmit={save}>
      {error && <div className="cloud-notice" role="alert">{translateServer(error)}</div>}
      <label className="pf-field">
        <span>{t('Sales arguments')} <small>{t('One per line')}</small></span>
        <textarea rows="5" value={form.selling_points} onChange={(event) => setForm({ ...form, selling_points: event.target.value })} placeholder={t('e.g. Saves two hours of work a day')} />
      </label>
      <label className="pf-field">
        <span>{t('Needs it solves')} <small>{t('One per line')}</small></span>
        <textarea rows="4" value={form.needs_solved} onChange={(event) => setForm({ ...form, needs_solved: event.target.value })} placeholder={t('e.g. The client loses orders because stock is not up to date')} />
      </label>
      <fieldset className="pf-faq-edit">
        <legend>{t('Frequent questions')}</legend>
        {form.faqs.map((faq, index) => (
          <div key={index} className="pf-faq-row">
            <input value={faq.question} maxLength={500} onChange={(event) => setFaq(index, 'question', event.target.value)} placeholder={t('Question')} aria-label={t('Question')} />
            <textarea rows="2" value={faq.answer} maxLength={5000} onChange={(event) => setFaq(index, 'answer', event.target.value)} placeholder={t('Answer')} aria-label={t('Answer')} />
            <button type="button" className="pf-link" onClick={() => setForm({ ...form, faqs: form.faqs.filter((_, i) => i !== index) })}>{t('Remove')}</button>
          </div>
        ))}
        {form.faqs.length < 50 && <button type="button" className="secondary-action" onClick={() => setForm({ ...form, faqs: [...form.faqs, { question: '', answer: '' }] })}>{t('Add question')}</button>}
      </fieldset>
      <div className="pf-actions">
        <button type="button" className="secondary-action" onClick={onCancel} disabled={busy}>{t('Cancel')}</button>
        <button type="submit" className="primary-action" disabled={busy}>{t(busy ? 'Saving…' : 'Save guide')}</button>
      </div>
    </form>
  )
}

function GuideList({ title, items, t }) {
  return (
    <section className="pf-section">
      <h3>{t(title)}</h3>
      {items.length ? <ul>{items.map((text, index) => <li key={index}>{text}</li>)}</ul> : <p className="pf-muted">{t('Nothing written yet.')}</p>}
    </section>
  )
}

function ItemDialog({ id, onClose, onChanged, t }) {
  const [item, setItem] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let live = true
    api.get(`/portfolio/${id}`)
      .then((response) => live && setItem(response.data.data))
      .catch((err) => live && setError(err.response?.data?.message || 'Could not load this item.'))
    return () => { live = false }
  }, [id])

  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape' && !editing) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, onClose])

  const saved = (next) => {
    setItem(next)
    setEditing(false)
    setNotice(ok('Sales guide saved.'))
    onChanged()
  }

  const guide = item?.guide
  return (
    <div className="pf-overlay" role="dialog" aria-modal="true" aria-label={item ? t(howToSell(item)) : t('Loading…')} onClick={(event) => event.target === event.currentTarget && !editing && onClose()}>
      <div className="pf-dialog">
        <button type="button" className="pf-close" onClick={onClose} aria-label={t('Close')}>×</button>
        {error && <div className="cloud-notice" role="alert">{translateServer(error)}</div>}
        {!item && !error && <p className="pf-muted">{t('Loading…')}</p>}
        {item && (
          <>
            <header className="pf-dialog-head">
              <span className={`pf-kind is-${item.kind.toLowerCase()}`}>{t(item.kind === 'SERVICE' ? 'Service' : 'Product')}</span>
              <span className="pf-category">{item.category}</span>
              <h2>{item.name}</h2>
              <span className="pf-sku">{item.sku}</span>
              <div className="pf-head-row"><Price item={item} t={t} /><Stock item={item} t={t} /></div>
            </header>
            {item.description && <p className="pf-text">{item.description}</p>}
            {item.specifications && (
              <section className="pf-section">
                <h3>{t('Features')}</h3>
                <p className="pf-text">{item.specifications}</p>
              </section>
            )}

            <div className="pf-academy">
              <div className="pf-academy-head">
                <h2>🎓 {t(howToSell(item))}</h2>
                {item.can_edit && !editing && <button type="button" className="secondary-action" onClick={() => { setNotice(''); setEditing(true) }}>{t('Edit guide')}</button>}
              </div>
              {notice && <div className={noticeClass(notice)} role="status">{t(notice)}</div>}
              {editing ? (
                <GuideEditor item={item} onSaved={saved} onCancel={() => setEditing(false)} t={t} />
              ) : (
                <>
                  <GuideList title="Sales arguments" items={guide.selling_points} t={t} />
                  <GuideList title="Needs it solves" items={guide.needs_solved} t={t} />
                  <section className="pf-section">
                    <h3>{t('Frequent questions')}</h3>
                    {guide.faqs.length
                      ? guide.faqs.map((faq, index) => (
                        <details key={index} className="pf-faq">
                          <summary>{faq.question}</summary>
                          <p>{faq.answer}</p>
                        </details>
                      ))
                      : <p className="pf-muted">{t('Nothing written yet.')}</p>}
                  </section>
                  {guide.updated_at && (
                    <p className="pf-updated">
                      {guide.updated_by
                        ? t('Updated by {name} on {date}', { name: guide.updated_by, date: new Date(guide.updated_at).toLocaleDateString(dateLocale()) })
                        : t('Updated on {date}', { date: new Date(guide.updated_at).toLocaleDateString(dateLocale()) })}
                    </p>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Portfolio() {
  const t = useT()
  const [items, setItems] = useState([])
  const [categories, setCategories] = useState([])
  const [canEdit, setCanEdit] = useState(false)
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [kind, setKind] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null)

  // Search as the seller types, without a request for every key.
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])

  const load = useCallback(async () => {
    setError('')
    try {
      const response = await api.get('/portfolio', { params: { q: q || undefined, category: category || undefined, kind: kind || undefined } })
      setItems(response.data.data)
      setCategories(response.data.meta.categories)
      setCanEdit(response.data.meta.can_edit)
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load the portfolio.')
    } finally {
      setLoading(false)
    }
  }, [q, category, kind])

  useEffect(() => { load() }, [load])
  const close = useCallback(() => setOpenId(null), [])
  const filtered = q || category || kind
  const total = categories.reduce((sum, c) => sum + c.count, 0)

  return (
    <section className="feature-page pf-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('SALES')}</div>
          <h1>{t('Commercial portfolio')}</h1>
          <p>{t('All our products and services, with prices, features and how to sell each one.')}</p>
        </div>
      </div>

      {error && <div className="cloud-notice" role="alert">{translateServer(error)}</div>}

      <div className="pf-toolbar">
        <input type="search" className="pf-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search by name or code…')} aria-label={t('Search products and services')} maxLength={100} />
        <div className="pf-kinds" role="group" aria-label={t('Type')}>
          {KINDS.map(([value, label]) => (
            <button key={value || 'all'} type="button" className={kind === value ? 'is-on' : ''} aria-pressed={kind === value} onClick={() => setKind(value)}>{t(label)}</button>
          ))}
        </div>
      </div>

      {categories.length > 0 && (
        <div className="pf-chips" role="group" aria-label={t('Categories')}>
          <button type="button" className={!category ? 'is-on' : ''} aria-pressed={!category} onClick={() => setCategory('')}>{t('All categories')} <small>{total}</small></button>
          {categories.map((c) => (
            <button key={c.name} type="button" className={category.toLowerCase() === c.name.toLowerCase() ? 'is-on' : ''} aria-pressed={category.toLowerCase() === c.name.toLowerCase()} onClick={() => setCategory(c.name)}>
              {c.name} <small>{c.count}</small>
            </button>
          ))}
        </div>
      )}

      {canEdit && <p className="pf-hint">{t('Add or change products in Commercial → Product Catalog. Open any item here to write its sales guide.')}</p>}

      {loading ? (
        <p className="pf-muted">{t('Loading…')}</p>
      ) : items.length === 0 ? (
        <div className="feature-panel pf-empty">{t(filtered ? 'Nothing matches this search.' : 'The portfolio is empty: products and services appear here when they are added in Commercial.')}</div>
      ) : (
        <>
          <p className="pf-count">{t('{count} items', { count: items.length })}</p>
          <div className="pf-grid">
            {items.map((item) => (
              <article key={item.product_id} className="pf-card">
                <div className="pf-card-top">
                  <span className={`pf-kind is-${item.kind.toLowerCase()}`}>{t(item.kind === 'SERVICE' ? 'Service' : 'Product')}</span>
                  <span className="pf-category">{item.category}</span>
                </div>
                <h2>{item.name}</h2>
                <span className="pf-sku">{item.sku}</span>
                {item.description && <p className="pf-desc">{item.description}</p>}
                {item.specifications && <p className="pf-specs" title={item.specifications}>{item.specifications}</p>}
                <div className="pf-card-foot">
                  <Price item={item} t={t} />
                  <Stock item={item} t={t} />
                </div>
                <button type="button" className="primary-action pf-sell" onClick={() => setOpenId(item.product_id)}>
                  🎓 {t(howToSell(item))}
                </button>
                {!item.has_guide && <small className="pf-muted pf-noguide">{t('No sales guide yet')}</small>}
              </article>
            ))}
          </div>
        </>
      )}

      {openId && <ItemDialog id={openId} onClose={close} onChanged={load} t={t} />}
    </section>
  )
}

export default Portfolio
