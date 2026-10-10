import { Router } from 'express';
import { healthRouter } from './health.js';
import { authRouter } from './auth.js';
import { usersRouter } from './users.js';
import { farmersRouter } from './farmers.js';
import { batchesRouter } from './batches.js';
import { millingRouter } from './milling.js';
import { verifyRouter } from './verify.js';
import { iotRouter } from './iot.js';
import { reportsRouter } from './reports.js';
import { filesRouter } from './files.js';
import { geoRouter } from './geo.js';

export const router = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(usersRouter);
router.use(farmersRouter);
router.use(batchesRouter);
router.use(millingRouter);
router.use(verifyRouter);
router.use(iotRouter);
router.use(reportsRouter);
router.use(filesRouter);
router.use(geoRouter);
