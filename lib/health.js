import express from 'express';
import config from '../config.js';
import { log } from './logger.js';

export function startHealth(state) {
  const app = express();
  app.get('/', (_, res) => res.send(`${config.name} is running. ${config.motto}.`));
  app.get('/health', (_, res) => res.status(200).json({ ok: true, connected: state.connected, uptime: process.uptime() }));
  app.listen(config.port, () => log.info(`health endpoint on :${config.port}/health`));
}
