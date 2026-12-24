import { z } from 'zod'
import { query, withTransaction } from '../config/database.js'
import { COMMERCIAL_MANAGE_ROLES, COMMERCIAL_READ_ROLES, isExternal } from '../config/roles.js'
import { writeAudit } from '../services/audit.js'
import { orgPredicate } from '../services/scope.js'

/**
 * Commercial portfolio (client, 24 Dec 2026): every active product and service with its price and features,
 * searchable by name and filtered by category, and a sales guide per item ("How to sell this product or
 * service": arguments, needs it solves, frequent questions). Sellers read it; managers keep it up to date.
 * Products themselves are created in Commercial → Products.
 */

export const PORTFOLIO_ROLES = [...COMMERCIAL_READ_ROLES, 'partner']
const httpError = (status, message) => Object.assign(new Error(message), { status })
const canEdit = (user) => COMMERCIAL_MANAGE_ROLES.includes(user.role)
const UUID = z.string().uuid()

/** Which products this user sees: staff by organisation scope (finance group-wide), partners every active one. */
function visible(user, params) {
  if (isExternal(user.role)) return 'p.active'
  params.push(user.role === 'finance' ? null : user.org_scope ?? null)
  return `p.active AND ${orgPredicate('p.owner_org_id', `$${params.length}`)}`
}

const money = (value) => Math.round(Number(value) * 100) / 100
function present(row) {
  const price = money(row.unit_price_eur)
  return {
    product_id: row.product_id,
    sku: row.sku,
    name: row.name,
    kind: row.kind,
    category: row.category,
    description: row.description,
    specifications: row.specifications,
    unit_price_eur: price,
    tax_rate: Number(row.tax_rate),
    price_with_tax_eur: money(price * (1 + Number(row.tax_rate) / 100)),
    stock_qty: row.kind === 'SERVICE' ? null : row.stock_qty,
    has_guide: Boolean(row.has_guide),
  }
}

const GUIDE = `(EXISTS (SELECT 1 FROM zx_product_sales_guides g WHERE g.product_id = p.product_id
                 AND (cardinality(g.selling_points) > 0 OR cardinality(g.needs_solved) > 0))
             OR EXISTS (SELECT 1 FROM zx_product_faqs f WHERE f.product_id = p.product_id)) AS has_guide`

/** GET /portfolio?q=&category=&kind= */
export async function listPortfolio(req, res) {
  const params = []
  const base = visible(req.user, params)
  const filters = [base]
  const q = String(req.query.q || '').trim().slice(0, 100)
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, (match) => `\\${match}`)}%`)
    filters.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`)
  }
  const category = String(req.query.category || '').trim().slice(0, 100)
  if (category) {
    params.push(category.toLowerCase())
    filters.push(`lower(p.category) = $${params.length}`)
  }
  const kind = String(req.query.kind || '').toUpperCase()
  if (kind === 'PRODUCT' || kind === 'SERVICE') {
    params.push(kind)
    filters.push(`p.kind = $${params.length}`)
  }
  const categoryParams = []
  const [items, categories] = await Promise.all([
    query(`SELECT p.*, ${GUIDE} FROM zx_products p WHERE ${filters.join(' AND ')} ORDER BY lower(p.category), lower(p.name) LIMIT 500`, params),
    query(
      `SELECT min(p.category) AS name, count(*)::int AS count FROM zx_products p WHERE ${visible(req.user, categoryParams)}
       GROUP BY lower(p.category) ORDER BY lower(min(p.category))`,
      categoryParams,
    ),
  ])
  return res.json({ data: items.rows.map(present), meta: { categories: categories.rows, can_edit: canEdit(req.user) } })
}

async function loadItem(req) {
  if (!UUID.safeParse(req.params.id).success) throw httpError(400, 'Invalid id.')
  const params = [req.params.id]
  const { rows } = await query(`SELECT p.*, ${GUIDE} FROM zx_products p WHERE p.product_id = $1 AND ${visible(req.user, params)}`, params)
  if (!rows[0]) throw httpError(404, 'Product or service not found.')
  return rows[0]
}

/** GET /portfolio/:id — the item with its sales guide. */
export async function getPortfolioItem(req, res) {
  const item = await loadItem(req)
  const [guide, faqs] = await Promise.all([
    query(
      `SELECT g.selling_points, g.needs_solved, g.updated_at, u.name AS updated_by
       FROM zx_product_sales_guides g LEFT JOIN users u ON u.id = g.updated_by WHERE g.product_id = $1`,
      [item.product_id],
    ),
    query('SELECT question, answer FROM zx_product_faqs WHERE product_id = $1 ORDER BY position', [item.product_id]),
  ])
  const g = guide.rows[0]
  return res.json({
    data: {
      ...present(item),
      guide: {
        selling_points: g?.selling_points || [],
        needs_solved: g?.needs_solved || [],
        faqs: faqs.rows,
        updated_at: g?.updated_at || null,
        updated_by: isExternal(req.user.role) ? null : g?.updated_by || null,
      },
      can_edit: canEdit(req.user),
    },
  })
}

const line = z.string().trim().min(2, 'Each point needs at least 2 characters.').max(500, 'Keep each point under 500 characters.')
const guideSchema = z.object({
  selling_points: z.array(line).max(30, 'Up to 30 sales arguments.').default([]),
  needs_solved: z.array(line).max(30, 'Up to 30 needs.').default([]),
  faqs: z.array(z.object({
    question: z.string().trim().min(3, 'Each question needs at least 3 characters.').max(500),
    answer: z.string().trim().min(1, 'Each question needs an answer.').max(5000),
  })).max(50, 'Up to 50 questions.').default([]),
})

/** PUT /portfolio/:id/guide — replaces the sales guide (managers and administrators). */
export async function saveGuide(req, res) {
  if (!canEdit(req.user)) throw httpError(403, 'Only managers and administrators can edit the sales guide.')
  const item = await loadItem(req)
  const parsed = guideSchema.safeParse(req.body || {})
  if (!parsed.success) throw httpError(400, parsed.error.issues[0]?.message || 'Invalid data.')
  const { selling_points: points, needs_solved: needs, faqs } = parsed.data
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO zx_product_sales_guides (product_id, selling_points, needs_solved, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (product_id) DO UPDATE SET selling_points = EXCLUDED.selling_points, needs_solved = EXCLUDED.needs_solved,
         updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [item.product_id, points, needs, req.user.sub],
    )
    await client.query('DELETE FROM zx_product_faqs WHERE product_id = $1', [item.product_id])
    for (const [position, faq] of faqs.entries()) {
      await client.query(
        'INSERT INTO zx_product_faqs (product_id, position, question, answer) VALUES ($1, $2, $3, $4)',
        [item.product_id, position, faq.question, faq.answer],
      )
    }
  })
  await writeAudit(req.user.sub, 'PORTFOLIO_GUIDE_UPDATED', 'zx_products', item.product_id, {
    selling_points: points.length, needs_solved: needs.length, faqs: faqs.length,
  })
  return getPortfolioItem(req, res)
}
