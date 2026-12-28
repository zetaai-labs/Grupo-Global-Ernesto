import { Router } from 'express'
import * as c from '../controllers/portfolio.controller.js'

// Mounted behind authenticate + PORTFOLIO_ROLES (sellers: commercial staff and partners).
const router = Router()
router.get('/', c.listPortfolio)
router.get('/:id', c.getPortfolioItem)
router.put('/:id/guide', c.saveGuide)

export default router
