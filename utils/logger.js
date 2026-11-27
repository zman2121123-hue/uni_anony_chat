'use strict';

const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const currentLevelName = (process.env.LOG_LEVEL || 'info').toLowerCase();
const currentLevel = LEVELS[currentLevelName] || LEVELS.info;

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return undefined;
  const copy = {};
  for (const [key, value] of Object.entries(meta)) {
    const lower = key.toLowerCase();
    if (
      lower.includes('token') ||
      lower.includes('secret') ||
      lower.includes('key') ||
      lower.includes('password')
    ) {
      copy[key] = '[REDACTED]';
    } else if (value instanceof Error) {
      copy[key] = {
        message: value.message,
        code: value.code,
        stack: process.env.NODE_ENV === 'production' ? undefined : value.stack,
      };
    } else {
      copy[key] = value;
    }
  }
  return copy;
}

function log(level, message, meta) {
  if ((LEVELS[level] || LEVELS.info) < currentLevel) return;
  const entry = {
    timestamp: new Date().toISOString(),
    level: level.toUpperCase(),
    message,
  };
  const safeMeta = sanitizeMeta(meta);
  if (safeMeta && Object.keys(safeMeta).length > 0) {
    entry.meta = safeMeta;
  }

  const output = JSON.stringify(entry);
  if (level === 'error') {
    console.error(output);
  } else if (level === 'warn') {
    console.warn(output);
  } else {
    console.log(output);
  }
}

const logger = {
  debug: (message, meta) => log('debug', message, meta),
  info: (message, meta) => log('info', message, meta),
  warn: (message, meta) => log('warn', message, meta),
  error: (message, meta) => log('error', message, meta),
};

module.exports = logger;