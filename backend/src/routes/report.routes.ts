import { Router } from 'express'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import { progressReport, progressReportCsv } from '../controllers/report.controller'
import { exportPayroll, getFreelancerPayroll, getPayroll, savePayroll } from '../controllers/payroll.controller'

// UC-18 and UC-19: Founder and Manager.
export const reportRouter = Router()
reportRouter.use(authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'))
reportRouter.get('/progress', progressReport)
reportRouter.get('/progress.csv', progressReportCsv)

// UC-19 (MH-16 / FH-15): both roles view; only the Manager saves the recap
// and its adjustments ("Penyesuaian diinput oleh Manajer").
export const payrollRouter = Router()
payrollRouter.use(authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'))
payrollRouter.get('/', getPayroll)
payrollRouter.get('/export.csv', exportPayroll)
payrollRouter.get('/freelancers/:id', getFreelancerPayroll)
payrollRouter.post('/', authorizeRoles('MANAGEMENT'), savePayroll)
