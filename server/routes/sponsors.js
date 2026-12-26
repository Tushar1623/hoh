import { Router } from 'express';
import mongoose from 'mongoose';
import Sponsor from '../models/Sponsor.js';
import { requireAuth } from '../middleware/auth.js';
import { requireDatabase } from '../middleware/database.js';

const router = Router();

function buildSponsorIdQuery(idParam) {
  if (idParam && mongoose.Types.ObjectId.isValid(idParam)) {
    return { _id: idParam };
  }
  return { _id: null };
}

// GET /api/sponsors (Public: list active sponsors sorted by sortOrder ASC)
router.get('/', requireDatabase, async (req, res, next) => {
  try {
    const sponsors = await Sponsor.find({ isActive: true }).sort({ sortOrder: 1, createdAt: -1 });
    res.json(sponsors);
  } catch (err) {
    next(err);
  }
});

// GET /api/sponsors/admin (Admin only: list all sponsors including inactive)
router.get('/admin', requireAuth, requireDatabase, async (req, res, next) => {
  try {
    const sponsors = await Sponsor.find().sort({ sortOrder: 1, createdAt: -1 });
    res.json(sponsors);
  } catch (err) {
    next(err);
  }
});

// POST /api/sponsors (Admin only: create sponsor)
router.post('/', requireAuth, requireDatabase, async (req, res, next) => {
  try {
    const { name, logo, website, description, isActive, sortOrder } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Sponsor name is required',
        code: 'VALIDATION_ERROR'
      });
    }

    const created = await Sponsor.create({
      name: name.trim(),
      logo: (logo || '').trim(),
      website: (website || '').trim(),
      description: (description || '').trim(),
      isActive: isActive !== false,
      sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 0
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// PATCH & PUT /api/sponsors/:id (Admin only: update sponsor)
const updateSponsorHandler = async (req, res, next) => {
  try {
    const idParam = req.params.id;
    const { name, logo, website, description, sortOrder, isActive } = req.body || {};
    const updateData = {};

    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Sponsor name is required',
          code: 'VALIDATION_ERROR'
        });
      }
      updateData.name = String(name).trim();
    }

    if (logo !== undefined) {
      updateData.logo = String(logo ?? '').trim();
    }

    if (website !== undefined) {
      updateData.website = String(website ?? '').trim();
    }

    if (description !== undefined) {
      updateData.description = String(description ?? '').trim();
    }

    if (sortOrder !== undefined) {
      updateData.sortOrder = Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 0;
    }

    if (isActive !== undefined) {
      updateData.isActive = Boolean(isActive);
    }

    const updated = await Sponsor.findOneAndUpdate(
      buildSponsorIdQuery(idParam),
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: 'Sponsor not found',
        code: 'NOT_FOUND'
      });
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
};

router.patch('/:id', requireAuth, requireDatabase, updateSponsorHandler);
router.put('/:id', requireAuth, requireDatabase, updateSponsorHandler);

// DELETE /api/sponsors/:id (Admin only: delete sponsor)
router.delete('/:id', requireAuth, requireDatabase, async (req, res, next) => {
  try {
    const idParam = req.params.id;
    const deleted = await Sponsor.findOneAndDelete(buildSponsorIdQuery(idParam));

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Sponsor not found',
        code: 'NOT_FOUND'
      });
    }

    res.json({
      success: true,
      message: 'Sponsor deleted successfully',
      id: idParam
    });
  } catch (err) {
    next(err);
  }
});

export default router;
