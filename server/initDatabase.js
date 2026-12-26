import { isDbConnected } from './db.js';
import Application from './models/Application.js';
import Event from './models/Event.js';
import FeaturedVideo from './models/FeaturedVideo.js';
import TicketSettings from './models/TicketSettings.js';
import SiteSettings from './models/SiteSettings.js';
import Sponsor from './models/Sponsor.js';
import SeasonSponsor from './models/SeasonSponsor.js';
import RecapSeason from './models/RecapSeason.js';
import RecapVideo from './models/RecapVideo.js';
import AdminSession from './models/AdminSession.js';

export const DATABASE_MODELS = [
  Application,
  Event,
  FeaturedVideo,
  TicketSettings,
  SiteSettings,
  Sponsor,
  SeasonSponsor,
  RecapSeason,
  RecapVideo,
  AdminSession
];

/**
 * Ensures all HoH MongoDB collections and indexes exist without inserting seed documents.
 */
export async function ensureDatabaseStructure(models = DATABASE_MODELS) {
  if (!isDbConnected()) {
    return { initialized: false, collections: [] };
  }

  const collections = [];

  for (const Model of models) {
    try {
      await Model.createCollection();
    } catch (err) {
      // Ignore NamespaceExists (code 48) when collection already exists
      if (err?.code !== 48 && err?.codeName !== 'NamespaceExists') {
        throw err;
      }
    }

    await Model.createIndexes();
    collections.push(Model.collection.collectionName);
  }

  return { initialized: true, collections };
}

export default ensureDatabaseStructure;
