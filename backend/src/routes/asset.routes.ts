import { Router } from 'express'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import { assetDownloadLog, createAsset, deleteAsset, downloadAsset, listAssets } from '../controllers/asset.controller'

// UC-16/17. Founder has the Aset menu and may add assets (keputusan konflik 4).
const router = Router()
router.use(authenticateToken)
router.get('/', listAssets)
router.post('/', createAsset)
router.post('/:id/download', downloadAsset)
router.get('/:id/downloads', authorizeRoles('FOUNDER', 'MANAGEMENT'), assetDownloadLog)
router.delete('/:id', deleteAsset)
export default router
