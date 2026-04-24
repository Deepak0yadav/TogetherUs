import * as eventsService from './events.service.js';

export async function createEventController(req, res) {
  try {
    const event = await eventsService.createEvent(req.body);
    return res.status(201).json({
      success: true,
      data: event,
    });
  } catch (err) {
    return res.status(400).json({
      error: err.message || 'Failed to create event',
    });
  }
}

export async function dashboardAnalyticsController(req, res) {
  try {
    const analytics = await eventsService.getDashboardAnalytics();
    return res.json(analytics);
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Failed to load analytics',
    });
  }
}
