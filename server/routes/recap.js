import { Router } from 'express';
import mongoose from 'mongoose';
import RecapSeason from '../models/RecapSeason.js';
import RecapVideo from '../models/RecapVideo.js';
import { requireAuth } from '../middleware/auth.js';
import { requireDatabase } from '../middleware/database.js';
import { extractYouTubeId, extractYouTubePlaylistId, getYouTubeThumbnail } from '../utils/youtube.js';

const VALID_STATUSES = ['published', 'draft'];

function isValidObjectId(id) {
  return Boolean(id && mongoose.Types.ObjectId.isValid(id));
}

function normalizeSlug(rawValue, fallbackSeasonNumber) {
  const base = String(rawValue || '').trim() || (fallbackSeasonNumber ? `season-${fallbackSeasonNumber}` : '');
  return base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function attachVideoCounts(seasons, { publishedOnly = true } = {}) {
  if (!seasons.length) return [];
  const seasonIds = seasons.map((s) => s._id);
  const match = { seasonId: { $in: seasonIds } };
  if (publishedOnly) {
    match.status = 'published';
  }

  const counts = await RecapVideo.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$seasonId',
        totalCount: { $sum: 1 },
        publishedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] }
        }
      }
    }
  ]);

  const countMap = new Map(counts.map((c) => [String(c._id), c]));

  return seasons.map((season) => {
    const obj = typeof season.toObject === 'function' ? season.toObject({ virtuals: true }) : season;
    const stats = countMap.get(String(obj._id));
    return {
      ...obj,
      videoCount: publishedOnly ? (stats?.publishedCount || 0) : (stats?.totalCount || 0),
      publishedVideoCount: stats?.publishedCount || 0
    };
  });
}

function validateSeasonInput(body = {}, { partial = false } = {}) {
  const data = {};
  const {
    seasonNumber,
    title,
    slug,
    description,
    year,
    coverImage,
    bannerImage,
    youtubePlaylistId,
    youtubePlaylistUrl,
    status,
    displayOrder
  } = body;

  if (!partial || seasonNumber !== undefined) {
    const num = Number(seasonNumber);
    if (!Number.isInteger(num) || num < 1) {
      return { error: 'Season number must be a whole number of 1 or greater' };
    }
    data.seasonNumber = num;
  }

  if (!partial || title !== undefined) {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      return { error: 'Season title is required' };
    }
    data.title = cleanTitle;
  }

  if (!partial || slug !== undefined) {
    const normalized = normalizeSlug(slug, data.seasonNumber);
    if (!normalized) {
      return { error: 'A valid URL slug is required (e.g. season-1)' };
    }
    data.slug = normalized;
  }

  if (description !== undefined) {
    data.description = String(description ?? '').trim();
  }

  if (year !== undefined) {
    if (year === '' || year === null) {
      data.year = null;
    } else {
      const parsedYear = Number(year);
      if (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
        return { error: 'Season year must be a valid 4-digit year' };
      }
      data.year = parsedYear;
    }
  }

  if (coverImage !== undefined) {
    data.coverImage = String(coverImage ?? '').trim();
  }

  if (bannerImage !== undefined) {
    data.bannerImage = String(bannerImage ?? '').trim();
  }

  const rawPlaylist = youtubePlaylistId !== undefined ? youtubePlaylistId : youtubePlaylistUrl;
  if (rawPlaylist !== undefined) {
    const cleanRaw = String(rawPlaylist ?? '').trim();
    if (!cleanRaw) {
      data.youtubePlaylistId = '';
    } else {
      const extracted = extractYouTubePlaylistId(cleanRaw);
      if (!extracted) {
        return { error: 'Please provide a valid YouTube playlist URL or playlist ID' };
      }
      data.youtubePlaylistId = extracted;
    }
  }

  if (status !== undefined) {
    if (!VALID_STATUSES.includes(status)) {
      return { error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` };
    }
    data.status = status;
  } else if (!partial) {
    data.status = 'published';
  }

  if (displayOrder !== undefined) {
    const order = Number(displayOrder);
    data.displayOrder = Number.isFinite(order) ? order : 0;
  } else if (!partial) {
    data.displayOrder = data.seasonNumber ?? 0;
  }

  return { data };
}

function validateVideoInput(body = {}, { partial = false } = {}) {
  const data = {};
  const {
    episodeNumber,
    title,
    description,
    youtubeVideoId,
    youtubeUrl,
    thumbnail,
    duration,
    category,
    publishedAt,
    status,
    displayOrder
  } = body;

  if (!partial || episodeNumber !== undefined) {
    const ep = Number(episodeNumber);
    if (!Number.isInteger(ep) || ep < 1) {
      return { error: 'Episode number must be a whole number of 1 or greater' };
    }
    data.episodeNumber = ep;
  }

  if (!partial || title !== undefined) {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      return { error: 'Video title is required' };
    }
    data.title = cleanTitle;
  }

  if (description !== undefined) {
    data.description = String(description ?? '').trim();
  }

  const rawVideoInput = youtubeVideoId !== undefined ? youtubeVideoId : youtubeUrl;
  if (!partial || rawVideoInput !== undefined) {
    const extractedId = extractYouTubeId(rawVideoInput);
    if (!extractedId) {
      return { error: 'Please provide a valid YouTube video URL or 11-character video ID' };
    }
    data.youtubeVideoId = extractedId;
  }

  if (thumbnail !== undefined) {
    data.thumbnail = String(thumbnail ?? '').trim();
  }

  if (!partial && !data.thumbnail && data.youtubeVideoId) {
    data.thumbnail = getYouTubeThumbnail(data.youtubeVideoId);
  } else if (partial && data.thumbnail === '' && data.youtubeVideoId) {
    data.thumbnail = getYouTubeThumbnail(data.youtubeVideoId);
  }

  if (duration !== undefined) {
    data.duration = String(duration ?? '').trim();
  }

  if (category !== undefined) {
    data.category = String(category ?? '').trim() || 'Performance';
  }

  if (publishedAt !== undefined) {
    if (!publishedAt) {
      data.publishedAt = new Date();
    } else {
      const parsedDate = new Date(publishedAt);
      if (isNaN(parsedDate.getTime())) {
        return { error: 'Invalid published date' };
      }
      data.publishedAt = parsedDate;
    }
  }

  if (status !== undefined) {
    if (!VALID_STATUSES.includes(status)) {
      return { error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` };
    }
    data.status = status;
  } else if (!partial) {
    data.status = 'published';
  }

  if (displayOrder !== undefined) {
    const order = Number(displayOrder);
    data.displayOrder = Number.isFinite(order) ? order : 0;
  }

  return { data };
}

/* ==========================================================================
   PUBLIC RECAP ROUTES (/api/recap)
   ========================================================================== */
export const publicRecapRouter = Router();

// GET /api/recap/seasons
publicRecapRouter.get('/seasons', requireDatabase, async (req, res, next) => {
  try {
    const seasons = await RecapSeason.find({ status: 'published' })
      .sort({ displayOrder: 1, seasonNumber: 1, createdAt: 1 });
    const enriched = await attachVideoCounts(seasons, { publishedOnly: true });
    res.json(enriched);
  } catch (err) {
    next(err);
  }
});

// GET /api/recap/seasons/:slug
publicRecapRouter.get('/seasons/:slug', requireDatabase, async (req, res, next) => {
  try {
    const cleanSlug = String(req.params.slug || '').trim().toLowerCase();
    const season = await RecapSeason.findOne({ slug: cleanSlug, status: 'published' });
    if (!season) {
      return res.status(404).json({
        success: false,
        message: 'Recap season not found',
        code: 'NOT_FOUND'
      });
    }

    const [enriched] = await attachVideoCounts([season], { publishedOnly: true });
    res.json(enriched);
  } catch (err) {
    next(err);
  }
});

// GET /api/recap/seasons/:slug/videos
publicRecapRouter.get('/seasons/:slug/videos', requireDatabase, async (req, res, next) => {
  try {
    const cleanSlug = String(req.params.slug || '').trim().toLowerCase();
    const season = await RecapSeason.findOne({ slug: cleanSlug, status: 'published' });
    if (!season) {
      return res.status(404).json({
        success: false,
        message: 'Recap season not found',
        code: 'NOT_FOUND'
      });
    }

    const videos = await RecapVideo.find({ seasonId: season._id, status: 'published' })
      .sort({ displayOrder: 1, episodeNumber: 1, createdAt: 1 });
    res.json(videos);
  } catch (err) {
    next(err);
  }
});

// GET /api/recap/videos/:id
publicRecapRouter.get('/videos/:id', requireDatabase, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        message: 'Recap video not found',
        code: 'NOT_FOUND'
      });
    }

    const video = await RecapVideo.findOne({ _id: id, status: 'published' })
      .populate({ path: 'seasonId', match: { status: 'published' }, select: 'seasonNumber title slug status' });

    if (!video || !video.seasonId) {
      return res.status(404).json({
        success: false,
        message: 'Recap video not found',
        code: 'NOT_FOUND'
      });
    }

    res.json(video);
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   ADMIN RECAP ROUTES (/api/admin/recap)
   ========================================================================== */
export const adminRecapRouter = Router();
adminRecapRouter.use(requireAuth, requireDatabase);

// GET /api/admin/recap/seasons
adminRecapRouter.get('/seasons', async (req, res, next) => {
  try {
    const seasons = await RecapSeason.find()
      .sort({ displayOrder: 1, seasonNumber: 1, createdAt: 1 });
    const enriched = await attachVideoCounts(seasons, { publishedOnly: false });
    res.json(enriched);
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/recap/seasons
adminRecapRouter.post('/seasons', async (req, res, next) => {
  try {
    const { data, error } = validateSeasonInput(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
        code: 'VALIDATION_ERROR'
      });
    }

    const existingSlug = await RecapSeason.findOne({ slug: data.slug }).select('_id');
    if (existingSlug) {
      return res.status(409).json({
        success: false,
        message: `A season with slug "${data.slug}" already exists.`,
        code: 'DUPLICATE'
      });
    }

    const created = await RecapSeason.create(data);
    const [enriched] = await attachVideoCounts([created], { publishedOnly: false });
    res.status(201).json(enriched);
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A season with this slug already exists.',
        code: 'DUPLICATE'
      });
    }
    next(err);
  }
});

// PUT & PATCH /api/admin/recap/seasons/:id
const updateSeasonHandler = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        message: 'Season not found',
        code: 'NOT_FOUND'
      });
    }

    const { data, error } = validateSeasonInput(req.body, { partial: true });
    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
        code: 'VALIDATION_ERROR'
      });
    }

    if (data.slug) {
      const conflict = await RecapSeason.findOne({ slug: data.slug, _id: { $ne: id } }).select('_id');
      if (conflict) {
        return res.status(409).json({
          success: false,
          message: `Another season already uses slug "${data.slug}".`,
          code: 'DUPLICATE'
        });
      }
    }

    const updated = await RecapSeason.findByIdAndUpdate(
      id,
      { $set: data },
      { returnDocument: 'after', runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: 'Season not found',
        code: 'NOT_FOUND'
      });
    }

    const [enriched] = await attachVideoCounts([updated], { publishedOnly: false });
    res.json(enriched);
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Another season already uses this slug.',
        code: 'DUPLICATE'
      });
    }
    next(err);
  }
};

adminRecapRouter.put('/seasons/:id', updateSeasonHandler);
adminRecapRouter.patch('/seasons/:id', updateSeasonHandler);

// DELETE /api/admin/recap/seasons/:id
adminRecapRouter.delete('/seasons/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        message: 'Season not found',
        code: 'NOT_FOUND'
      });
    }

    const season = await RecapSeason.findById(id);
    if (!season) {
      return res.status(404).json({
        success: false,
        message: 'Season not found',
        code: 'NOT_FOUND'
      });
    }

    const videoCount = await RecapVideo.countDocuments({ seasonId: id });
    if (videoCount > 0 && req.query.cascade !== 'true') {
      return res.status(409).json({
        success: false,
        message: `Season "${season.title}" contains ${videoCount} video(s). Delete videos first or confirm cascade deletion.`,
        code: 'HAS_VIDEOS',
        videoCount
      });
    }

    let deletedVideos = 0;
    if (videoCount > 0) {
      const delRes = await RecapVideo.deleteMany({ seasonId: id });
      deletedVideos = delRes.deletedCount || 0;
    }

    await RecapSeason.findByIdAndDelete(id);

    res.json({
      success: true,
      message: 'Season deleted successfully',
      id,
      deletedVideos
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/recap/seasons/:id/videos
adminRecapRouter.get('/seasons/:id/videos', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        message: 'Season not found',
        code: 'NOT_FOUND'
      });
    }

    const season = await RecapSeason.findById(id).select('_id');
    if (!season) {
      return res.status(404).json({
        success: false,
        message: 'Season not found',
        code: 'NOT_FOUND'
      });
    }

    const videos = await RecapVideo.find({ seasonId: id })
      .sort({ displayOrder: 1, episodeNumber: 1, createdAt: 1 });
    res.json(videos);
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/recap/seasons/:id/videos
adminRecapRouter.post('/seasons/:id/videos', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        message: 'Season not found',
        code: 'NOT_FOUND'
      });
    }

    const season = await RecapSeason.findById(id).select('_id');
    if (!season) {
      return res.status(404).json({
        success: false,
        message: 'Season not found',
        code: 'NOT_FOUND'
      });
    }

    // Default episodeNumber and displayOrder sequentially if omitted
    const bodyWithDefaults = { ...req.body };
    if (bodyWithDefaults.episodeNumber === undefined || bodyWithDefaults.episodeNumber === '') {
      const latestEp = await RecapVideo.findOne({ seasonId: id }).sort({ episodeNumber: -1 }).select('episodeNumber');
      bodyWithDefaults.episodeNumber = (latestEp?.episodeNumber || 0) + 1;
    }

    const { data, error } = validateVideoInput(bodyWithDefaults);
    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
        code: 'VALIDATION_ERROR'
      });
    }

    const existingEpisode = await RecapVideo.findOne({ seasonId: id, episodeNumber: data.episodeNumber }).select('_id');
    if (existingEpisode) {
      return res.status(409).json({
        success: false,
        message: `Episode ${data.episodeNumber} already exists in this season.`,
        code: 'DUPLICATE'
      });
    }

    if (data.displayOrder === undefined) {
      const lastOrdered = await RecapVideo.findOne({ seasonId: id }).sort({ displayOrder: -1 }).select('displayOrder');
      data.displayOrder = (lastOrdered?.displayOrder ?? -1) + 1;
    }

    const created = await RecapVideo.create({
      ...data,
      seasonId: id
    });

    res.status(201).json(created);
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'An episode with this episode number already exists in this season.',
        code: 'DUPLICATE'
      });
    }
    next(err);
  }
});

// PUT & PATCH /api/admin/recap/seasons/:id/videos/reorder
const reorderVideosHandler = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { orderedIds } = req.body || {};

    if (!isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        message: 'Season not found',
        code: 'NOT_FOUND'
      });
    }

    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'orderedIds array is required',
        code: 'VALIDATION_ERROR'
      });
    }

    const validIds = orderedIds.filter((vid) => isValidObjectId(vid));
    if (validIds.length !== orderedIds.length) {
      return res.status(400).json({
        success: false,
        message: 'All orderedIds must be valid video IDs',
        code: 'VALIDATION_ERROR'
      });
    }

    const ops = validIds.map((vid, index) => ({
      updateOne: {
        filter: { _id: vid, seasonId: id },
        update: { $set: { displayOrder: index } }
      }
    }));

    await RecapVideo.bulkWrite(ops);
    const updatedList = await RecapVideo.find({ seasonId: id })
      .sort({ displayOrder: 1, episodeNumber: 1, createdAt: 1 });

    res.json(updatedList);
  } catch (err) {
    next(err);
  }
};

adminRecapRouter.put('/seasons/:id/videos/reorder', reorderVideosHandler);
adminRecapRouter.patch('/seasons/:id/videos/reorder', reorderVideosHandler);

// PUT & PATCH /api/admin/recap/videos/:id
const updateVideoHandler = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        message: 'Video not found',
        code: 'NOT_FOUND'
      });
    }

    const currentVideo = await RecapVideo.findById(id);
    if (!currentVideo) {
      return res.status(404).json({
        success: false,
        message: 'Video not found',
        code: 'NOT_FOUND'
      });
    }

    const { data, error } = validateVideoInput(req.body, { partial: true });
    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
        code: 'VALIDATION_ERROR'
      });
    }

    if (data.episodeNumber !== undefined && data.episodeNumber !== currentVideo.episodeNumber) {
      const conflict = await RecapVideo.findOne({
        seasonId: currentVideo.seasonId,
        episodeNumber: data.episodeNumber,
        _id: { $ne: id }
      }).select('_id');
      if (conflict) {
        return res.status(409).json({
          success: false,
          message: `Episode ${data.episodeNumber} already exists in this season.`,
          code: 'DUPLICATE'
        });
      }
    }

    if (data.thumbnail === '' && (data.youtubeVideoId || currentVideo.youtubeVideoId)) {
      data.thumbnail = getYouTubeThumbnail(data.youtubeVideoId || currentVideo.youtubeVideoId);
    }

    const updated = await RecapVideo.findByIdAndUpdate(
      id,
      { $set: data },
      { returnDocument: 'after', runValidators: true }
    );

    res.json(updated);
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'An episode with this episode number already exists in this season.',
        code: 'DUPLICATE'
      });
    }
    next(err);
  }
};

adminRecapRouter.put('/videos/:id', updateVideoHandler);
adminRecapRouter.patch('/videos/:id', updateVideoHandler);

// DELETE /api/admin/recap/videos/:id
adminRecapRouter.delete('/videos/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        message: 'Video not found',
        code: 'NOT_FOUND'
      });
    }

    const deleted = await RecapVideo.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Video not found',
        code: 'NOT_FOUND'
      });
    }

    res.json({
      success: true,
      message: 'Video deleted successfully',
      id
    });
  } catch (err) {
    next(err);
  }
});

export default {
  publicRecapRouter,
  adminRecapRouter
};
