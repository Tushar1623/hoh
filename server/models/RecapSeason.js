import mongoose from 'mongoose';

const recapSeasonSchema = new mongoose.Schema({
  seasonNumber: {
    type: Number,
    required: [true, 'Season number is required'],
    min: [1, 'Season number must be at least 1'],
    index: true
  },
  title: {
    type: String,
    required: [true, 'Season title is required'],
    trim: true
  },
  slug: {
    type: String,
    required: [true, 'Season slug is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must contain only lowercase letters, numbers, and hyphens'],
    index: true
  },
  description: {
    type: String,
    default: '',
    trim: true
  },
  year: {
    type: Number,
    default: null
  },
  coverImage: {
    type: String,
    default: '',
    trim: true
  },
  bannerImage: {
    type: String,
    default: '',
    trim: true
  },
  characterImage: {
    type: String,
    default: '',
    trim: true
  },
  winner: {
    name: {
      type: String,
      default: '',
      trim: true
    },
    characterImage: {
      type: String,
      default: '',
      trim: true
    },
    animatedAsset: {
      type: String,
      default: '',
      trim: true
    },
    bio: {
      type: String,
      default: '',
      trim: true
    }
  },
  featuredVideoId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RecapVideo',
    default: null
  },
  youtubePlaylistId: {
    type: String,
    default: '',
    trim: true
  },
  status: {
    type: String,
    enum: {
      values: ['published', 'draft'],
      message: '{VALUE} is not a valid season status'
    },
    default: 'published',
    index: true
  },
  displayOrder: {
    type: Number,
    default: 0,
    index: true
  }
}, {
  timestamps: true,
  collection: 'recap_seasons',
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

recapSeasonSchema.index({ status: 1, displayOrder: 1, seasonNumber: 1 });

recapSeasonSchema.virtual('id').get(function () {
  return this._id.toHexString();
});

export default mongoose.model('RecapSeason', recapSeasonSchema, 'recap_seasons');
