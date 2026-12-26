import { Router } from 'express';
import TicketSettings from '../models/TicketSettings.js';
import { requireAuth } from '../middleware/auth.js';
import { requireDatabase } from '../middleware/database.js';
import { VALID_TICKET_AVAILABILITIES, isValidUrl } from '../utils/validation.js';

const router = Router();

// GET /api/tickets (Public: get ticket settings or null)
router.get('/', requireDatabase, async (req, res, next) => {
  try {
    const tickets = await TicketSettings.findOne({ key: 'ticket_settings' });
    res.json(tickets || null);
  } catch (err) {
    next(err);
  }
});

// PATCH & PUT /api/tickets (Admin only: update ticket settings)
const updateTicketHandler = async (req, res, next) => {
  try {
    const { generalPrice, vipPrice, bookingUrl, availability } = req.body || {};

    const parsedGeneralPrice = generalPrice !== undefined && generalPrice !== '' ? Number(generalPrice) : 0;
    const parsedVipPrice = vipPrice !== undefined && vipPrice !== '' ? Number(vipPrice) : 0;
    if (!Number.isFinite(parsedGeneralPrice) || parsedGeneralPrice < 0 || !Number.isFinite(parsedVipPrice) || parsedVipPrice < 0) {
      return res.status(400).json({
        success: false,
        message: 'Ticket prices must be valid non-negative numbers',
        code: 'VALIDATION_ERROR'
      });
    }

    const cleanBookingUrl = typeof bookingUrl === 'string' ? bookingUrl.trim() : '';
    if (cleanBookingUrl && !isValidUrl(cleanBookingUrl)) {
      return res.status(400).json({
        success: false,
        message: 'Booking URL must be a valid http:// or https:// URL',
        code: 'VALIDATION_ERROR'
      });
    }

    const nextAvailability = availability || 'OPEN';
    if (!VALID_TICKET_AVAILABILITIES.includes(nextAvailability)) {
      return res.status(400).json({
        success: false,
        message: `Invalid availability status: ${nextAvailability}. Allowed: ${VALID_TICKET_AVAILABILITIES.join(', ')}`,
        code: 'VALIDATION_ERROR'
      });
    }

    const updated = await TicketSettings.findOneAndUpdate(
      { key: 'ticket_settings' },
      {
        $set: {
          generalPrice: parsedGeneralPrice,
          vipPrice: parsedVipPrice,
          bookingUrl: cleanBookingUrl,
          availability: nextAvailability
        }
      },
      { new: true, upsert: true, runValidators: true }
    );

    res.json({
      success: true,
      message: 'Ticket settings updated successfully',
      data: updated
    });
  } catch (err) {
    next(err);
  }
};

router.patch('/', requireAuth, requireDatabase, updateTicketHandler);
router.put('/', requireAuth, requireDatabase, updateTicketHandler);

export default router;
