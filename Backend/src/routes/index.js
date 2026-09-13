import { Router } from 'express';
import { healthRouter } from './health.js';
import { authRouter } from './auth.js';
import { batchesRouter } from './batches.js';
import { verifyRouter } from './verify.js';
import { iotRouter } from './iot.js';
import { reportsRouter } from './reports.js';
import { filesRouter } from './files.js';

export const router = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(batchesRouter);
router.use(verifyRouter);
router.use(iotRouter);
router.use(reportsRouter);
router.use(filesRouter);
