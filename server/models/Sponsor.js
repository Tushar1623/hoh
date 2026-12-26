import mongoose from 'mongoose';

const sponsorSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Sponsor name is required'],
    trim: true
  },
  slug: {
    type: String,
    lowercase: true,
    trim: true,
    sparse: true,
    unique: true,
    match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must contain only lowercase letters, numbers, and hyphens']
  },
  logo: {
    type: String,
    default: '',
    trim: true
  },
  website: {
    type: String,
    default: '',
    trim: true
  },
  description: {
    type: String,
    default: '',
    trim: true
  },
  shortDescription: {
    type: String,
    default: '',
    trim: true
  },
  fullDescription: {
    type: String,
    default: '',
    trim: true
  },
  socialLinks: {
    instagram: { type: String, default: '', trim: true },
    facebook: { type: String, default: '', trim: true },
    linkedin: { type: String, default: '', trim: true },
    youtube: { type: String, default: '', trim: true },
    twitter: { type: String, default: '', trim: true },
    other: {
      type: [String],
      default: []
    }
  },
  status: {
    type: String,
    enum: {
      values: ['published', 'draft'],
      message: '{VALUE} is not a valid sponsor status'
    },
    default: 'published',
    index: true
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  sortOrder: {
    type: Number,
    default: 0,
    index: true
  }
}, {
  timestamps: true,
  collection: 'sponsors',
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

sponsorSchema.index({ isActive: 1, status: 1, sortOrder: 1, createdAt: -1 });

sponsorSchema.virtual('id').get(function () {
  return this._id.toHexString();
});

export default mongoose.model('Sponsor', sponsorSchema, 'sponsors');
