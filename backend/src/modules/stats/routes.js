import { Router } from 'express';
import { getMatchedPairsCount } from './stats.service.js';

const router = Router();

router.get('/matched-pairs', async (_req, res) => {
  try {
    const count = await getMatchedPairsCount();
    return res.json({ totalPairsMatched: count });
  } catch (err) {
    console.error('Stats fetch error:', err);
    return res.json({ totalPairsMatched: 0 });
  }
});

export default router;
