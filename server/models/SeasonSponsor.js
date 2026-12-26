import mongoose from 'mongoose';

const seasonSponsorSchema = new mongoose.Schema({
  seasonId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RecapSeason',
    required: [true, 'Season reference is required'],
    index: true
  },
  sponsorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sponsor',
    required: [true, 'Sponsor reference is required'],
    index: true
  },
  displayOrder: {
    type: Number,
    default: 0,
    index: true
  },
  sponsorTier: {
    type: String,
    default: 'Partner',
    trim: true
  },
  status: {
    type: String,
    enum: {
      values: ['published', 'draft'],
      message: '{VALUE} is not a valid season sponsor status'
    },
    default: 'published',
    index: true
  }
}, {
  timestamps: true,
  collection: 'recap_season_sponsors',
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

seasonSponsorSchema.index({ seasonId: 1, sponsorId: 1 }, { unique: true });
seasonSponsorSchema.index({ seasonId: 1, status: 1, displayOrder: 1 });

seasonSponsorSchema.virtual('id').get(function () {
  return this._id.toHexString();
});

export default mongoose.model('SeasonSponsor', seasonSponsorSchema, 'recap_season_sponsors');
