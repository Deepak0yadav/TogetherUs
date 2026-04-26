import * as eventsService from './events.service.js';
import * as profileService from './publicProfile.service.js';
import * as slotService from './slot.service.js';
import { broadcastSlotUpdate, broadcastStageUpdate } from './event-socket-handlers.js';
import { getIO } from '../../socket.js';
import { sendNotification, NOTIFICATION_TYPES } from './notification.service.js';
import { sendLiveNowNotifications } from './notification-worker.js';

// ---------- Events ----------

export async function listEvents(req, res, next) {
  try {
    const { status, limit, offset } = req.query;
    const events = await eventsService.listEvents({
      status: status || undefined,
      limit:  limit  ? parseInt(limit, 10)  : 20,
      offset: offset ? parseInt(offset, 10) : 0,
    });
    res.json({ events });
  } catch (err) {
    next(err);
  }
}

export async function getEventById(req, res, next) {
  try {
    const snapshot = await eventsService.getEventSnapshot(req.params.eventId);
    if (!snapshot) return res.status(404).json({ error: 'Event not found' });
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
}

export async function createEvent(req, res, next) {
  try {
    const {
      title,
      description,
      scheduled_at,
      max_male_slots,
      max_female_slots,
      max_other_slots,
      duration_minutes,
      metadata,
    } = req.body ?? {};

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'title is required' });
    }
    if (!scheduled_at) {
      return res.status(400).json({ error: 'scheduled_at is required' });
    }

    const event = await eventsService.createEvent({
      title: title.trim(),
      description,
      host_user_id: req.user.id,
      scheduled_at,
      max_male_slots,
      max_female_slots,
      max_other_slots,
      duration_minutes,
      metadata,
    });
    res.status(201).json({ event });
  } catch (err) {
    next(err);
  }
}

export async function transitionStatus(req, res, next) {
  try {
    const { eventId } = req.params;
    const { status } = req.body ?? {};

    if (!status) return res.status(400).json({ error: 'status is required' });

    const event = await eventsService.getEvent(eventId);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    if (event.host_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the event host can change event status' });
    }

    const updated = await eventsService.transitionEventStatus(eventId, status);

    // Broadcast stage change to all clients watching this event
    broadcastStageUpdate(getIO(), eventId, status).catch(() => {});

    // Fire event_live_now emails when the event goes live
    if (status === 'live') {
      sendLiveNowNotifications(eventId, updated.title, updated.scheduled_at).catch(() => {});
    }

    res.json({ event: updated });
  } catch (err) {
    next(err);
  }
}

// ---------- Waitlist ----------

export async function joinWaitlist(req, res, next) {
  try {
    const { eventId } = req.params;

    // Public profile gate
    const eligible = await profileService.isProfileComplete(req.user.id);
    if (!eligible) {
      return res.status(403).json({
        error: 'Public profile incomplete',
        code:  'PROFILE_INCOMPLETE',
      });
    }

    const event = await eventsService.getEvent(eventId);
    if (!event) return res.status(404).json({ error: 'Event not found' });

    const profile = await profileService.getProfile(req.user.id);
    const { participant, created } = await eventsService.joinWaitlist(
      eventId,
      req.user.id,
      profile?.gender ?? req.user.gender
    );

    if (created || participant?.status === 'confirmed') {
      const notificationType =
        participant?.status === 'confirmed'
          ? NOTIFICATION_TYPES.SEAT_CONFIRMED
          : NOTIFICATION_TYPES.WAITLIST_JOINED;

      sendNotification(eventId, req.user.id, notificationType, {
        email:       req.user.email,
        name:        req.user.name,
        eventTitle:  event.title,
        scheduledAt: event.scheduled_at,
      }).catch(() => {});
    }

    res.status(created ? 201 : 200).json({ participant, created });
  } catch (err) {
    next(err);
  }
}

// ---------- Live join / leave ----------

export async function joinLive(req, res, next) {
  try {
    const { eventId } = req.params;

    // Public profile gate
    const eligible = await profileService.isProfileComplete(req.user.id);
    if (!eligible) {
      return res.status(403).json({
        error: 'Public profile incomplete',
        code:  'PROFILE_INCOMPLETE',
      });
    }

    const liveEvent = await eventsService.getEvent(eventId);
    if (!liveEvent) return res.status(404).json({ error: 'Event not found' });
    if (liveEvent.status !== 'live') {
      return res.status(409).json({ error: 'Event is not live yet' });
    }

    const liveProfile = await profileService.getProfile(req.user.id);
    // Reserve slot (transactional SELECT FOR UPDATE inside slotService)
    const participant = await slotService.reserveSlot(
      eventId,
      req.user.id,
      liveProfile?.gender ?? req.user.gender
    );

    // Advance to joined_live if coming from confirmed
    let final = participant;
    if (participant.status === 'confirmed') {
      final = await eventsService.updateParticipantStatus(eventId, req.user.id, 'joined_live');
    }

    // seat_confirmed email — idempotent so safe to fire every join attempt
    sendNotification(eventId, req.user.id, NOTIFICATION_TYPES.SEAT_CONFIRMED, {
      email:       req.user.email,
      name:        req.user.name,
      eventTitle:  liveEvent.title,
      scheduledAt: liveEvent.scheduled_at,
    }).catch(() => {});

    // Broadcast updated slot counts to all watching clients
    broadcastSlotUpdate(getIO(), eventId).catch(() => {});

    res.json({ participant: final });
  } catch (err) {
    next(err);
  }
}

export async function leaveEvent(req, res, next) {
  try {
    const { eventId } = req.params;
    const participant = await eventsService.updateParticipantStatus(
      eventId,
      req.user.id,
      'left_live'
    );

    broadcastSlotUpdate(getIO(), eventId).catch(() => {});

    res.json({ participant });
  } catch (err) {
    next(err);
  }
}

// ---------- Snapshot (polling fallback) ----------

export async function getSnapshot(req, res, next) {
  try {
    const snapshot = await eventsService.getEventSnapshot(req.params.eventId);
    if (!snapshot) return res.status(404).json({ error: 'Event not found' });
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
}

// ---------- My participant status ----------

export async function getMyParticipation(req, res, next) {
  try {
    const participant = await eventsService.getParticipant(
      req.params.eventId,
      req.user.id
    );
    res.json({ participant: participant ?? null });
  } catch (err) {
    next(err);
  }
}
