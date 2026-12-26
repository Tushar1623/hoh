import { Router } from 'express';
import mongoose from 'mongoose';
import RecapSeason from '../models/RecapSeason.js';
import RecapVideo from '../models/RecapVideo.js';
import Sponsor from '../models/Sponsor.js';
import SeasonSponsor from '../models/SeasonSponsor.js';
import { requireAuth } from '../middleware/auth.js';
import { requireDatabase } from '../middleware/database.js';
import { extractYouTubeId, extractYouTubePlaylistId, getYouTubeThumbnail } from '../utils/youtube.js';
import { sanitizeMediaOrUrl, slugifyText } from '../utils/validation.js';

const VALID_STATUSES = ['published', 'draft'];

function isValidObjectId(id) {
  return Boolean(id && mongoose.Types.ObjectId.isValid(id));
}

function normalizeSlug(rawValue, fallbackSeasonNumber) {
  return slugifyText(rawValue, fallbackSeasonNumber ? `season-${fallbackSeasonNumber}` : '');
}

/**
 * Enforces a single featured video per season and keeps RecapSeason.featuredVideoId in sync.
 */
async function syncSeasonFeaturedVideo(seasonId, targetVideoId = null) {
  if (!isValidObjectId(seasonId)) return;

  if (targetVideoId && isValidObjectId(targetVideoId)) {
    await RecapVideo.updateMany(
      { seasonId, _id: { $ne: targetVideoId }, isFeatured: true },
      { $set: { isFeatured: false } }
    );
    await RecapVideo.findOneAndUpdate(
      { _id: targetVideoId, seasonId },
      { $set: { isFeatured: true } }
    );
    await RecapSeason.findByIdAndUpdate(
      seasonId,
      { $set: { featuredVideoId: targetVideoId } }
    );
  } else {
    await RecapVideo.updateMany(
      { seasonId, isFeatured: true },
      { $set: { isFeatured: false } }
    );
    await RecapSeason.findByIdAndUpdate(
      seasonId,
      { $set: { featuredVideoId: null } }
    );
  }
}

/**
 * Serializes SeasonSponsor rows joined with active/published master Sponsor data.
 */
async function getSeasonSponsorsPayload(seasonId, { publishedOnly = true } = {}) {
  const query = { seasonId };
  if (publishedOnly) {
    query.status = 'published';
  }

  const assignments = await SeasonSponsor.find(query)
    .sort({ displayOrder: 1, createdAt: 1 })
    .populate('sponsorId');

  const results = [];
  for (const row of assignments) {
    const sponsor = row.sponsorId;
    if (!sponsor) continue;

    const sponsorIsPublic = sponsor.isActive !== false && sponsor.status !== 'draft';
    if (publishedOnly && !sponsorIsPublic) continue;

    const shortDesc = sponsor.shortDescription || sponsor.description || '';
    const fullDesc = sponsor.fullDescription || sponsor.description || shortDesc;

    results.push({
      assignmentId: row.id,
      seasonId: String(row.seasonId),
      sponsorId: sponsor.id,
      sponsorTier: row.sponsorTier || 'Partner',
      displayOrder: row.displayOrder ?? 0,
      assignmentStatus: row.status || 'published',
      id: sponsor.id,
      name: sponsor.name,
      slug: sponsor.slug || '',
      logo: sponsor.logo || '',
      shortDescription: shortDesc,
      fullDescription: fullDesc,
      description: shortDesc,
      website: sponsor.website || '',
      socialLinks: {
        instagram: sponsor.socialLinks?.instagram || '',
        facebook: sponsor.socialLinks?.facebook || '',
        linkedin: sponsor.socialLinks?.linkedin || '',
        youtube: sponsor.socialLinks?.youtube || '',
        twitter: sponsor.socialLinks?.twitter || '',
        other: Array.isArray(sponsor.socialLinks?.other) ? sponsor.socialLinks.other.filter(Boolean) : []
      },
      isActive: sponsor.isActive !== false,
      status: sponsor.status || (sponsor.isActive === false ? 'draft' : 'published')
    });
  }

  return results;
}

/**
 * Attaches video counts, sponsor counts, resolved winner artwork, and featured video metadata.
 */
async function enrichSeasons(seasons, { publishedOnly = true } = {}) {
  if (!seasons.length) return [];
  const seasonIds = seasons.map((s) => s._id);

  const videoMatch = { seasonId: { $in: seasonIds } };
  if (publishedOnly) {
    videoMatch.status = 'published';
  }

  const [videoCounts, sponsorAssignments, allSeasonVideos] = await Promise.all([
    RecapVideo.aggregate([
      { $match: videoMatch },
      {
        $group: {
          _id: '$seasonId',
          totalCount: { $sum: 1 },
          publishedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] }
          }
        }
      }
    ]),
    SeasonSponsor.find({
      seasonId: { $in: seasonIds },
      ...(publishedOnly ? { status: 'published' } : {})
    }).populate('sponsorId', '_id isActive status'),
    RecapVideo.find(videoMatch).sort({ isFeatured: -1, displayOrder: 1, episodeNumber: 1, createdAt: 1 })
  ]);

  const countMap = new Map(videoCounts.map((c) => [String(c._id), c]));

  const sponsorCountMap = new Map();
  for (const link of sponsorAssignments) {
    if (!link.sponsorId) continue;
    if (publishedOnly && (link.sponsorId.isActive === false || link.sponsorId.status === 'draft')) {
      continue;
    }
    const sid = String(link.seasonId);
    sponsorCountMap.set(sid, (sponsorCountMap.get(sid) || 0) + 1);
  }

  const videosBySeason = new Map();
  for (const v of allSeasonVideos) {
    const sid = String(v.seasonId);
    if (!videosBySeason.has(sid)) videosBySeason.set(sid, []);
    videosBySeason.get(sid).push(v);
  }

  return seasons.map((season) => {
    const obj = typeof season.toObject === 'function' ? season.toObject({ virtuals: true }) : { ...season };
    const sid = String(obj._id);
    const stats = countMap.get(sid);
    const seasonVideos = videosBySeason.get(sid) || [];

    let featuredVideo = null;
    if (obj.featuredVideoId) {
      featuredVideo = seasonVideos.find((v) => String(v._id) === String(obj.featuredVideoId)) || null;
    }
    if (!featuredVideo) {
      featuredVideo = seasonVideos.find((v) => v.isFeatured) || seasonVideos[0] || null;
    }

    const resolvedCharacter = obj.winner?.characterImage || obj.characterImage || '';
    const resolvedAnimated = obj.winner?.animatedAsset || '';

    return {
      ...obj,
      characterImage: resolvedCharacter,
      winner: {
        name: obj.winner?.name || '',
        characterImage: resolvedCharacter,
        animatedAsset: resolvedAnimated,
        bio: obj.winner?.bio || ''
      },
      featuredVideoId: obj.featuredVideoId ? String(obj.featuredVideoId) : (featuredVideo?.id || null),
      featuredVideo: featuredVideo
        ? (typeof featuredVideo.toObject === 'function' ? featuredVideo.toObject({ virtuals: true }) : featuredVideo)
        : null,
      videoCount: publishedOnly ? (stats?.publishedCount || 0) : (stats?.totalCount || 0),
      publishedVideoCount: stats?.publishedCount || 0,
      sponsorCount: sponsorCountMap.get(sid) || 0
    };
  });
}

async function validateSeasonInput(body = {}, { partial = false, existingSeasonId = null } = {}) {
  const data = {};
  const {
    seasonNumber,
    title,
    slug,
    description,
    year,
    coverImage,
    bannerImage,
    characterImage,
    winner,
    featuredVideoId,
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
    const cleanSlug = normalizeSlug(slug, data.seasonNumber);
    if (!cleanSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
      return { error: 'Slug must contain only lowercase letters, numbers, and hyphens' };
    }
    data.slug = cleanSlug;
  }

  if (description !== undefined) {
    data.description = String(description ?? '').trim();
  }

  if (year !== undefined) {
    if (year === null || year === '') {
      data.year = null;
    } else {
      const parsedYear = Number(year);
      if (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
        return { error: 'Year must be a valid 4-digit year' };
      }
      data.year = parsedYear;
    }
  }

  if (coverImage !== undefined) {
    const res = sanitizeMediaOrUrl(coverImage, { label: 'Cover image' });
    if (res.error) return { error: res.error };
    data.coverImage = res.value;
  }

  if (bannerImage !== undefined) {
    const res = sanitizeMediaOrUrl(bannerImage, { label: 'Banner image' });
    if (res.error) return { error: res.error };
    data.bannerImage = res.value;
  }

  // Support both nested winner object and top-level characterImage symmetrically
  if (winner !== undefined || characterImage !== undefined) {
    const winnerInput = typeof winner === 'object' && winner !== null ? winner : {};
    const nextWinner = {};

    if (winnerInput.name !== undefined) {
      nextWinner.name = String(winnerInput.name ?? '').trim();
    }
    if (winnerInput.bio !== undefined) {
      nextWinner.bio = String(winnerInput.bio ?? '').trim();
    }

    const rawChar = winnerInput.characterImage !== undefined ? winnerInput.characterImage : characterImage;
    if (rawChar !== undefined) {
      const res = sanitizeMediaOrUrl(rawChar, { label: 'Winner character image' });
      if (res.error) return { error: res.error };
      nextWinner.characterImage = res.value;
      data.characterImage = res.value;
    }

    if (winnerInput.animatedAsset !== undefined) {
      const res = sanitizeMediaOrUrl(winnerInput.animatedAsset, { label: 'Animated character asset' });
      if (res.error) return { error: res.error };
      nextWinner.animatedAsset = res.value;
    }

    data.winnerFields = nextWinner;
  }

  if (featuredVideoId !== undefined) {
    if (!featuredVideoId) {
      data.featuredVideoId = null;
    } else if (!isValidObjectId(featuredVideoId)) {
      return { error: 'Featured video reference is invalid' };
    } else {
      if (existingSeasonId) {
        const videoDoc = await RecapVideo.findOne({ _id: featuredVideoId, seasonId: existingSeasonId }).select('_id');
        if (!videoDoc) {
          return { error: 'Featured video must belong to this season' };
        }
      }
      data.featuredVideoId = featuredVideoId;
    }
  }

  const rawPlaylist = youtubePlaylistId !== undefined ? youtubePlaylistId : youtubePlaylistUrl;
  if (rawPlaylist !== undefined) {
    const trimmed = String(rawPlaylist ?? '').trim();
    if (!trimmed) {
      data.youtubePlaylistId = '';
    } else {
      const extracted = extractYouTubePlaylistId(trimmed);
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
    isFeatured,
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
    const res = sanitizeMediaOrUrl(thumbnail, { label: 'Video thumbnail' });
    if (res.error) return { error: res.error };
    data.thumbnail = res.value;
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

  if (isFeatured !== undefined) {
    data.isFeatured = Boolean(isFeatured);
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
    const enriched = await enrichSeasons(seasons, { publishedOnly: true });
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

    const [enriched] = await enrichSeasons([season], { publishedOnly: true });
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

// GET /api/recap/seasons/:slug/sponsors
publicRecapRouter.get('/seasons/:slug/sponsors', requireDatabase, async (req, res, next) => {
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

    const sponsors = await getSeasonSponsorsPayload(season._id, { publishedOnly: true });
    res.json(sponsors);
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

// GET /api/recap/sponsors/:idOrSlug
publicRecapRouter.get('/sponsors/:idOrSlug', requireDatabase, async (req, res, next) => {
  try {
    const param = String(req.params.idOrSlug || '').trim();
    const query = isValidObjectId(param)
      ? { _id: param }
      : { slug: param.toLowerCase() };

    const sponsor = await Sponsor.findOne({
      ...query,
      isActive: true,
      $or: [{ status: 'published' }, { status: { $exists: false } }]
    });

    if (!sponsor) {
      return res.status(404).json({
        success: false,
        message: 'Sponsor not found',
        code: 'NOT_FOUND'
      });
    }

    const shortDesc = sponsor.shortDescription || sponsor.description || '';
    res.json({
      ...sponsor.toObject({ virtuals: true }),
      shortDescription: shortDesc,
      fullDescription: sponsor.fullDescription || sponsor.description || shortDesc
    });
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
    const enriched = await enrichSeasons(seasons, { publishedOnly: false });
    res.json(enriched);
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/recap/seasons
adminRecapRouter.post('/seasons', async (req, res, next) => {
  try {
    const { data, error } = await validateSeasonInput(req.body);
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

    const { winnerFields, ...seasonData } = data;
    if (winnerFields) {
      seasonData.winner = {
        name: winnerFields.name || '',
        characterImage: winnerFields.characterImage || '',
        animatedAsset: winnerFields.animatedAsset || '',
        bio: winnerFields.bio || ''
      };
    }

    const created = await RecapSeason.create(seasonData);
    const [enriched] = await enrichSeasons([created], { publishedOnly: false });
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

    const currentSeason = await RecapSeason.findById(id);
    if (!currentSeason) {
      return res.status(404).json({
        success: false,
        message: 'Season not found',
        code: 'NOT_FOUND'
      });
    }

    const { data, error } = await validateSeasonInput(req.body, { partial: true, existingSeasonId: id });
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

    const { winnerFields, ...updateFields } = data;
    if (winnerFields) {
      const mergedWinner = {
        name: currentSeason.winner?.name || '',
        characterImage: currentSeason.winner?.characterImage || currentSeason.characterImage || '',
        animatedAsset: currentSeason.winner?.animatedAsset || '',
        bio: currentSeason.winner?.bio || '',
        ...winnerFields
      };
      updateFields.winner = mergedWinner;
      updateFields.characterImage = mergedWinner.characterImage || '';
    }

    const updated = await RecapSeason.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { returnDocument: 'after', runValidators: true }
    );

    if (updateFields.featuredVideoId !== undefined) {
      await syncSeasonFeaturedVideo(id, updateFields.featuredVideoId);
    }

    const refreshed = await RecapSeason.findById(id);
    const [enriched] = await enrichSeasons([refreshed || updated], { publishedOnly: false });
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

    const delSponsors = await SeasonSponsor.deleteMany({ seasonId: id });
    await RecapSeason.findByIdAndDelete(id);

    res.json({
      success: true,
      message: 'Season deleted successfully',
      id,
      deletedVideos,
      detachedSponsors: delSponsors.deletedCount || 0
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

    if (created.isFeatured) {
      await syncSeasonFeaturedVideo(id, created._id);
    }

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

    if (data.isFeatured === true) {
      await syncSeasonFeaturedVideo(currentVideo.seasonId, updated._id);
    } else if (data.isFeatured === false) {
      const seasonDoc = await RecapSeason.findById(currentVideo.seasonId).select('featuredVideoId');
      if (seasonDoc?.featuredVideoId && String(seasonDoc.featuredVideoId) === String(updated._id)) {
        await RecapSeason.findByIdAndUpdate(currentVideo.seasonId, { $set: { featuredVideoId: null } });
      }
    }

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

    await RecapSeason.updateOne(
      { _id: deleted.seasonId, featuredVideoId: deleted._id },
      { $set: { featuredVideoId: null } }
    );

    res.json({
      success: true,
      message: 'Video deleted successfully',
      id
    });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   ADMIN SEASON-SPONSOR RELATIONSHIPS (/api/admin/recap/seasons/:id/sponsors)
   ========================================================================== */

// GET /api/admin/recap/seasons/:id/sponsors
adminRecapRouter.get('/seasons/:id/sponsors', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(404).json({ success: false, message: 'Season not found', code: 'NOT_FOUND' });
    }
    const season = await RecapSeason.findById(id).select('_id');
    if (!season) {
      return res.status(404).json({ success: false, message: 'Season not found', code: 'NOT_FOUND' });
    }

    const sponsors = await getSeasonSponsorsPayload(id, { publishedOnly: false });
    res.json(sponsors);
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/recap/seasons/:id/sponsors
adminRecapRouter.post('/seasons/:id/sponsors', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { sponsorId, sponsorTier, displayOrder, status } = req.body || {};

    if (!isValidObjectId(id)) {
      return res.status(404).json({ success: false, message: 'Season not found', code: 'NOT_FOUND' });
    }
    if (!isValidObjectId(sponsorId)) {
      return res.status(400).json({ success: false, message: 'Valid sponsor selection is required', code: 'VALIDATION_ERROR' });
    }

    const [season, sponsor] = await Promise.all([
      RecapSeason.findById(id).select('_id'),
      Sponsor.findById(sponsorId).select('_id name')
    ]);
    if (!season) {
      return res.status(404).json({ success: false, message: 'Season not found', code: 'NOT_FOUND' });
    }
    if (!sponsor) {
      return res.status(404).json({ success: false, message: 'Selected sponsor does not exist', code: 'NOT_FOUND' });
    }

    const existing = await SeasonSponsor.findOne({ seasonId: id, sponsorId }).select('_id');
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `"${sponsor.name}" is already assigned to this season.`,
        code: 'DUPLICATE'
      });
    }

    let orderVal = Number(displayOrder);
    if (!Number.isFinite(orderVal)) {
      const last = await SeasonSponsor.findOne({ seasonId: id }).sort({ displayOrder: -1 }).select('displayOrder');
      orderVal = (last?.displayOrder ?? -1) + 1;
    }

    const cleanStatus = VALID_STATUSES.includes(status) ? status : 'published';
    await SeasonSponsor.create({
      seasonId: id,
      sponsorId,
      sponsorTier: String(sponsorTier || 'Partner').trim() || 'Partner',
      displayOrder: orderVal,
      status: cleanStatus
    });

    const list = await getSeasonSponsorsPayload(id, { publishedOnly: false });
    res.status(201).json(list);
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Sponsor is already assigned to this season.',
        code: 'DUPLICATE'
      });
    }
    next(err);
  }
});

// PUT & PATCH /api/admin/recap/seasons/:id/sponsors/reorder
const reorderSeasonSponsorsHandler = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { orderedIds } = req.body || {};

    if (!isValidObjectId(id)) {
      return res.status(404).json({ success: false, message: 'Season not found', code: 'NOT_FOUND' });
    }
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return res.status(400).json({ success: false, message: 'orderedIds array is required', code: 'VALIDATION_ERROR' });
    }

    const validIds = orderedIds.filter((aid) => isValidObjectId(aid));
    if (validIds.length !== orderedIds.length) {
      return res.status(400).json({ success: false, message: 'All orderedIds must be valid assignment IDs', code: 'VALIDATION_ERROR' });
    }

    await SeasonSponsor.bulkWrite(
      validIds.map((aid, idx) => ({
        updateOne: {
          filter: { _id: aid, seasonId: id },
          update: { $set: { displayOrder: idx } }
        }
      }))
    );

    const updatedList = await getSeasonSponsorsPayload(id, { publishedOnly: false });
    res.json(updatedList);
  } catch (err) {
    next(err);
  }
};

adminRecapRouter.put('/seasons/:id/sponsors/reorder', reorderSeasonSponsorsHandler);
adminRecapRouter.patch('/seasons/:id/sponsors/reorder', reorderSeasonSponsorsHandler);

// PUT & PATCH /api/admin/recap/seasons/:id/sponsors/:assignmentId
const updateSeasonSponsorHandler = async (req, res, next) => {
  try {
    const { id, assignmentId } = req.params;
    if (!isValidObjectId(id) || !isValidObjectId(assignmentId)) {
      return res.status(404).json({ success: false, message: 'Season sponsor link not found', code: 'NOT_FOUND' });
    }

    const updates = {};
    const { sponsorTier, displayOrder, status } = req.body || {};
    if (sponsorTier !== undefined) {
      updates.sponsorTier = String(sponsorTier || '').trim() || 'Partner';
    }
    if (displayOrder !== undefined && Number.isFinite(Number(displayOrder))) {
      updates.displayOrder = Number(displayOrder);
    }
    if (status !== undefined) {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({ success: false, message: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}`, code: 'VALIDATION_ERROR' });
      }
      updates.status = status;
    }

    const updated = await SeasonSponsor.findOneAndUpdate(
      { _id: assignmentId, seasonId: id },
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Season sponsor assignment not found', code: 'NOT_FOUND' });
    }

    const list = await getSeasonSponsorsPayload(id, { publishedOnly: false });
    res.json(list);
  } catch (err) {
    next(err);
  }
};

adminRecapRouter.put('/seasons/:id/sponsors/:assignmentId', updateSeasonSponsorHandler);
adminRecapRouter.patch('/seasons/:id/sponsors/:assignmentId', updateSeasonSponsorHandler);

// DELETE /api/admin/recap/seasons/:id/sponsors/:assignmentId
// Removes sponsor from ONLY this season; master sponsor record stays intact.
adminRecapRouter.delete('/seasons/:id/sponsors/:assignmentId', async (req, res, next) => {
  try {
    const { id, assignmentId } = req.params;
    if (!isValidObjectId(id) || !isValidObjectId(assignmentId)) {
      return res.status(404).json({ success: false, message: 'Season sponsor assignment not found', code: 'NOT_FOUND' });
    }

    const deleted = await SeasonSponsor.findOneAndDelete({ _id: assignmentId, seasonId: id });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Season sponsor assignment not found', code: 'NOT_FOUND' });
    }

    res.json({
      success: true,
      message: 'Sponsor removed from this season successfully',
      assignmentId
    });
  } catch (err) {
    next(err);
  }
});

export default {
  publicRecapRouter,
  adminRecapRouter
};
