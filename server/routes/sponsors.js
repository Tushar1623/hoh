import { Router } from 'express';
import mongoose from 'mongoose';
import Sponsor from '../models/Sponsor.js';
import SeasonSponsor from '../models/SeasonSponsor.js';
import { requireAuth } from '../middleware/auth.js';
import { requireDatabase } from '../middleware/database.js';
import { sanitizeMediaOrUrl, slugifyText } from '../utils/validation.js';

const router = Router();
const VALID_STATUSES = ['published', 'draft'];

function buildSponsorIdQuery(idParam) {
  if (idParam && mongoose.Types.ObjectId.isValid(idParam)) {
    return { _id: idParam };
  }
  return { _id: null };
}

async function ensureUniqueSponsorSlug(desiredSlug, excludeId = null) {
  const base = slugifyText(desiredSlug, 'partner') || 'partner';
  let candidate = base;
  let suffix = 2;

  // Resolve collisions cleanly when generating a slug from a brand name
  while (true) {
    const conflict = await Sponsor.findOne({
      slug: candidate,
      ...(excludeId ? { _id: { $ne: excludeId } } : {})
    }).select('_id');
    if (!conflict) return candidate;
    candidate = `${base}-${suffix++}`;
  }
}

function normalizeSponsorDoc(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject({ virtuals: true }) : { ...doc };
  const shortDesc = obj.shortDescription || obj.description || '';
  const fullDesc = obj.fullDescription || obj.description || shortDesc;
  const active = obj.isActive !== false && obj.status !== 'draft';
  const status = obj.status || (active ? 'published' : 'draft');

  return {
    ...obj,
    shortDescription: shortDesc,
    fullDescription: fullDesc,
    description: shortDesc,
    socialLinks: {
      instagram: obj.socialLinks?.instagram || '',
      facebook: obj.socialLinks?.facebook || '',
      linkedin: obj.socialLinks?.linkedin || '',
      youtube: obj.socialLinks?.youtube || '',
      twitter: obj.socialLinks?.twitter || '',
      other: Array.isArray(obj.socialLinks?.other) ? obj.socialLinks.other.filter(Boolean) : []
    },
    isActive: active,
    status
  };
}

async function validateSponsorPayload(body = {}, { partial = false, excludeId = null } = {}) {
  const data = {};
  const {
    name,
    slug,
    logo,
    website,
    description,
    shortDescription,
    fullDescription,
    socialLinks,
    isActive,
    status,
    sortOrder
  } = body;

  if (!partial || name !== undefined) {
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return { error: 'Sponsor name is required' };
    }
    data.name = cleanName;
  }

  if (slug !== undefined) {
    const cleanSlug = slugifyText(slug);
    if (!cleanSlug) {
      return { error: 'Sponsor slug must contain letters or numbers' };
    }
    const conflict = await Sponsor.findOne({
      slug: cleanSlug,
      ...(excludeId ? { _id: { $ne: excludeId } } : {})
    }).select('_id');
    if (conflict) {
      return { error: `A sponsor with slug "${cleanSlug}" already exists.`, statusCode: 409 };
    }
    data.slug = cleanSlug;
  } else if (!partial && data.name) {
    data.slug = await ensureUniqueSponsorSlug(data.name);
  }

  if (logo !== undefined) {
    const res = sanitizeMediaOrUrl(logo, { allowRelative: true, allowData: true, label: 'Sponsor logo' });
    if (res.error) return { error: res.error };
    data.logo = res.value;
  }

  if (website !== undefined) {
    const res = sanitizeMediaOrUrl(website, { allowRelative: false, allowData: false, label: 'Official website' });
    if (res.error) return { error: res.error };
    data.website = res.value;
  }

  if (shortDescription !== undefined || description !== undefined) {
    const shortVal = String(shortDescription !== undefined ? shortDescription : description ?? '').trim();
    data.shortDescription = shortVal;
    data.description = shortVal;
  }

  if (fullDescription !== undefined) {
    data.fullDescription = String(fullDescription ?? '').trim();
  }

  if (socialLinks !== undefined) {
    if (typeof socialLinks !== 'object' || socialLinks === null || Array.isArray(socialLinks)) {
      return { error: 'socialLinks must be an object' };
    }
    const normalizedLinks = {};
    for (const platform of ['instagram', 'facebook', 'linkedin', 'youtube', 'twitter']) {
      if (socialLinks[platform] !== undefined) {
        const res = sanitizeMediaOrUrl(socialLinks[platform], {
          allowRelative: false,
          allowData: false,
          label: `${platform} URL`
        });
        if (res.error) return { error: res.error };
        normalizedLinks[platform] = res.value;
      }
    }

    if (socialLinks.other !== undefined) {
      const rawList = Array.isArray(socialLinks.other) ? socialLinks.other : [socialLinks.other];
      const cleanedOther = [];
      for (const item of rawList) {
        const rawUrl = typeof item === 'string' ? item : item?.url;
        if (!String(rawUrl || '').trim()) continue;
        const res = sanitizeMediaOrUrl(rawUrl, {
          allowRelative: false,
          allowData: false,
          label: 'Other social link'
        });
        if (res.error) return { error: res.error };
        cleanedOther.push(res.value);
      }
      normalizedLinks.other = cleanedOther;
    }

    data.socialLinks = normalizedLinks;
  }

  if (sortOrder !== undefined) {
    data.sortOrder = Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 0;
  }

  if (status !== undefined) {
    if (!VALID_STATUSES.includes(status)) {
      return { error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` };
    }
    data.status = status;
    data.isActive = status === 'published';
  } else if (isActive !== undefined) {
    const active = Boolean(isActive);
    data.isActive = active;
    data.status = active ? 'published' : 'draft';
  } else if (!partial) {
    data.isActive = true;
    data.status = 'published';
  }

  return { data };
}

// GET /api/sponsors (Public: list published & active sponsors sorted by sortOrder ASC)
router.get('/', requireDatabase, async (req, res, next) => {
  try {
    const sponsors = await Sponsor.find({
      isActive: true,
      $or: [{ status: 'published' }, { status: { $exists: false } }]
    }).sort({ sortOrder: 1, createdAt: -1 });
    res.json(sponsors.map(normalizeSponsorDoc));
  } catch (err) {
    next(err);
  }
});

// GET /api/sponsors/admin (Admin only: list all sponsors including inactive/draft)
router.get('/admin', requireAuth, requireDatabase, async (req, res, next) => {
  try {
    const sponsors = await Sponsor.find().sort({ sortOrder: 1, createdAt: -1 });
    res.json(sponsors.map(normalizeSponsorDoc));
  } catch (err) {
    next(err);
  }
});

// POST /api/sponsors (Admin only: create sponsor)
router.post('/', requireAuth, requireDatabase, async (req, res, next) => {
  try {
    const { data, error, statusCode } = await validateSponsorPayload(req.body || {});
    if (error) {
      return res.status(statusCode || 400).json({
        success: false,
        message: error,
        code: statusCode === 409 ? 'DUPLICATE' : 'VALIDATION_ERROR'
      });
    }

    const created = await Sponsor.create(data);
    res.status(201).json(normalizeSponsorDoc(created));
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A sponsor with this slug already exists.',
        code: 'DUPLICATE'
      });
    }
    next(err);
  }
});

// PATCH & PUT /api/sponsors/:id (Admin only: update sponsor)
const updateSponsorHandler = async (req, res, next) => {
  try {
    const idParam = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(idParam)) {
      return res.status(404).json({
        success: false,
        message: 'Sponsor not found',
        code: 'NOT_FOUND'
      });
    }

    const existing = await Sponsor.findById(idParam);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Sponsor not found',
        code: 'NOT_FOUND'
      });
    }

    const { data, error, statusCode } = await validateSponsorPayload(req.body || {}, {
      partial: true,
      excludeId: idParam
    });
    if (error) {
      return res.status(statusCode || 400).json({
        success: false,
        message: error,
        code: statusCode === 409 ? 'DUPLICATE' : 'VALIDATION_ERROR'
      });
    }

    // Backfill missing slug on older records or sync updated socialLinks subfields safely
    if (!existing.slug && !data.slug) {
      data.slug = await ensureUniqueSponsorSlug(data.name || existing.name, idParam);
    }
    if (data.socialLinks) {
      const mergedSocial = {
        instagram: existing.socialLinks?.instagram || '',
        facebook: existing.socialLinks?.facebook || '',
        linkedin: existing.socialLinks?.linkedin || '',
        youtube: existing.socialLinks?.youtube || '',
        twitter: existing.socialLinks?.twitter || '',
        other: Array.isArray(existing.socialLinks?.other) ? existing.socialLinks.other : [],
        ...data.socialLinks
      };
      data.socialLinks = mergedSocial;
    }

    const updated = await Sponsor.findOneAndUpdate(
      buildSponsorIdQuery(idParam),
      { $set: data },
      { returnDocument: 'after', runValidators: true }
    );

    res.json(normalizeSponsorDoc(updated));
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Another sponsor already uses this slug.',
        code: 'DUPLICATE'
      });
    }
    next(err);
  }
};

router.patch('/:id', requireAuth, requireDatabase, updateSponsorHandler);
router.put('/:id', requireAuth, requireDatabase, updateSponsorHandler);

// DELETE /api/sponsors/:id (Admin only: delete sponsor & detach from all seasons)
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

    const removedLinks = await SeasonSponsor.deleteMany({ sponsorId: deleted._id });

    res.json({
      success: true,
      message: 'Sponsor deleted successfully',
      id: idParam,
      detachedSeasons: removedLinks.deletedCount || 0
    });
  } catch (err) {
    next(err);
  }
});

export default router;
