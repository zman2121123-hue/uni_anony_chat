'use strict';

require('dotenv').config();

const requiredVars = [
  'BOT_TOKEN',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
];

const missingVars = requiredVars.filter(
  (name) => !process.env[name] || process.env[name].trim() === ''
);

if (missingVars.length > 0) {
  throw new Error(
    `Missing required environment variables: ${missingVars.join(', ')}. Check your .env file.`
  );
}

if (!/^https:\/\/.+/.test(process.env.SUPABASE_URL.trim())) {
  throw new Error('SUPABASE_URL must be a valid https:// URL.');
}

const nodeEnv = (process.env.NODE_ENV || 'development').trim().toLowerCase();
const port = Number.parseInt(process.env.PORT || '3000', 10);

if (Number.isNaN(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid integer between 1 and 65535.');
}

const adminTelegramIds = new Set(
  (process.env.ADMIN_TELEGRAM_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => /^\d+$/.test(id))
    .map((id) => Number(id))
);

const useWebhook =
  (process.env.USE_WEBHOOK || '').trim().toLowerCase() === 'true' ||
  (nodeEnv === 'production' && Boolean(process.env.WEBHOOK_DOMAIN));

const webhookDomain = (process.env.WEBHOOK_DOMAIN || '').trim().replace(/\/+$/, '');
const webhookSecret = (process.env.WEBHOOK_SECRET || '').trim();

if (useWebhook && !/^https:\/\/.+/.test(webhookDomain)) {
  throw new Error(
    'WEBHOOK_DOMAIN must be a valid https:// URL when webhook mode is enabled.'
  );
}

const config = Object.freeze({
  botToken: process.env.BOT_TOKEN.trim(),
  supabaseUrl: process.env.SUPABASE_URL.trim(),
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY.trim(),
  adminTelegramIds,
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port,
  useWebhook,
  webhookDomain,
  webhookSecret,
  logLevel: (process.env.LOG_LEVEL || 'info').trim().toLowerCase(),
subscription: Object.freeze({
    priceEtb: Number.parseInt(process.env.SUBSCRIPTION_PRICE_ETB || '70', 10),
    durationDays: Number.parseInt(process.env.SUBSCRIPTION_DURATION_DAYS || '60', 10),
    telebirrNumber: (process.env.TELEBIRR_NUMBER || 'Not configured').trim(),
    telebirrName: (process.env.TELEBIRR_NAME || 'CampusAnon').trim(),
    cbeAccount: (process.env.CBE_ACCOUNT || 'Not configured').trim(),
    cbeName: (process.env.CBE_NAME || 'CampusAnon').trim(),
  }),

});

module.exports = config;