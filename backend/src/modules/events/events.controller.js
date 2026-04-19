import * as eventsService from './events.service.js';

export async function joinEventController(req, res) {
  try {
    const { eventId } = req.params;
    const result = await eventsService.joinEvent(eventId, req.user);

    if (result.status === 'full') {
      return res.status(409).json({ error: 'Event full' });
    }

    return res.json(result);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to join event' });
  }
}

