import { Router } from 'express';
import { getLatestTraffic } from '../controllers/traffic.js';

export const trafficRouter = Router();

trafficRouter.get('/latest', getLatestTraffic);
