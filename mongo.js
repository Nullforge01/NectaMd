import { MongoClient } from 'mongodb';
import config from '../config.js';

let db;
export async function getMongo() {
  if (db) return db;
  if (!config.session.mongoUri) throw new Error('MONGO_URI is required when SESSION_MODE=mongo');
  const client = new MongoClient(config.session.mongoUri);
  await client.connect();
  db = client.db('necta_md');
  return db;
}
