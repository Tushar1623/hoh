import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
  path: [path.resolve(process.cwd(), '.env'), path.resolve(__dirname, '../../.env')],
  quiet: true
});

import { connectDB, disconnectDB, getDbError } from '../db.js';
import { ensureDatabaseStructure } from '../initDatabase.js';

async function initDatabase() {
  console.log('\n=============================================');
  console.log('House of Humour — Database Structure Setup');
  console.log('=============================================\n');

  const connected = await connectDB();
  if (!connected) {
    console.error(`Unable to initialize database: ${getDbError() || 'Connection failed'}`);
    process.exit(1);
  }

  try {
    const result = await ensureDatabaseStructure();
    console.log(`Initialized ${result.collections.length} collections: ${result.collections.join(', ')}`);
    console.log('Indexes synced. Collections are clean and ready.\n');
  } catch (err) {
    console.error('Database structure setup failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

initDatabase();
