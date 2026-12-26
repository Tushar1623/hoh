import mongoose from 'mongoose';

const recapVideoSchema = new mongoose.Schema({
  seasonId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RecapSeason',
    required: [true, 'Season reference is required'],
    index: true
  },
  episodeNumber: {
    type: Number,
    required: [true, 'Episode number is required'],
    min: [1, 'Episode number must be at least 1']
  },
  title: {
    type: String,
    required: [true, 'Video title is required'],
    trim: true
  },
  description: {
    type: String,
    default: '',
    trim: true
  },
  youtubeVideoId: {
    type: String,
    required: [true, 'Valid YouTube video ID is required'],
    trim: true,
    match: [/^[a-zA-Z0-9_-]{11}$/, 'YouTube video ID must be 11 valid characters']
  },
  thumbnail: {
    type: String,
    default: '',
    trim: true
  },
  duration: {
    type: String,
    default: '',
    trim: true
  },
  category: {
    type: String,
    default: 'Performance',
    trim: true
  },
  isFeatured: {
    type: Boolean,
    default: false,
    index: true
  },
  publishedAt: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: {
      values: ['published', 'draft'],
      message: '{VALUE} is not a valid video status'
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
  collection: 'recap_videos',
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

recapVideoSchema.index({ seasonId: 1, status: 1, displayOrder: 1, episodeNumber: 1 });
recapVideoSchema.index({ seasonId: 1, isFeatured: 1 });
recapVideoSchema.index({ seasonId: 1, episodeNumber: 1 }, { unique: true });

recapVideoSchema.virtual('id').get(function () {
  return this._id.toHexString();
});

export default mongoose.model('RecapVideo', recapVideoSchema, 'recap_videos');
