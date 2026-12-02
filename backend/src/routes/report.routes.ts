import { Router } from 'express'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import { progressReport, progressReportCsv } from '../controllers/report.controller'
import { exportRecap, getRates, listRecaps, previewPayroll, saveRecap, updateRates } from '../controllers/payroll.controller'

// UC-18 and UC-19: Founder and Manager.
export const reportRouter = Router()
reportRouter.use(authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'))
reportRouter.get('/progress', progressReport)
reportRouter.get('/progress.csv', progressReportCsv)

export const payrollRouter = Router()
payrollRouter.use(authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'))
payrollRouter.get('/rates', getRates)
payrollRouter.put('/rates', updateRates)
payrollRouter.get('/preview', previewPayroll)
payrollRouter.get('/recaps', listRecaps)
payrollRouter.post('/recaps', saveRecap)
payrollRouter.get('/recaps/:id/export.csv', exportRecap)
