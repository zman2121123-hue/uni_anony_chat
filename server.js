'use strict';

const http = require('http');
const crypto = require('crypto');
const config = require('./config/env');
const logger = require('./utils/logger');
const { testDatabaseConnection } = require('./config/supabase');
const { createBot } = require('./app');

let bot;
let httpServer;
let shuttingDown = false;

async function startServer() {
  logger.info('Starting Anonymous University Chat Bot', {
    env: config.nodeEnv,
    mode: config.useWebhook ? 'webhook' : 'polling',
  });

  // 1. Verify Supabase database connectivity & schema
  await testDatabaseConnection();

  // 2. Create bot instance and configure Telegram command menu
  bot = createBot();

  await bot.telegram.setMyCommands([
    { command: 'start', description: 'Start bot or open main menu' },
    { command: 'menu', description: 'Show main menu' },
    { command: 'next', description: 'Find a new chat partner' },
    { command: 'stop', description: 'End current chat or cancel search' },
    { command: 'cancel', description: 'Cancel current input prompt' },
    { command: 'help', description: 'Show help and privacy guide' },
  ]);

  // 3. Start Webhook (Production) or Long Polling (Development)
  if (config.useWebhook) {
    const secretToken =
      config.webhookSecret || crypto.randomBytes(24).toString('hex');
    const webhookPath = '/telegram/webhook';
    const webhookUrl = `${config.webhookDomain}${webhookPath}`;

    const webhookHandler = bot.webhookCallback(webhookPath, { secretToken });

    httpServer = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', mode: 'webhook' }));
        return;
      }

      if (req.method === 'POST' && req.url === webhookPath) {
        return webhookHandler(req, res);
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not Found' }));
    });

    await new Promise((resolve) => {
      httpServer.listen(config.port, resolve);
    });

    await bot.telegram.setWebhook(webhookUrl, {
      secret_token: secretToken,
      drop_pending_updates: true,
    });

    logger.info('Bot running in production webhook mode', {
      port: config.port,
      webhookUrl,
    });
  } else {
    // Lightweight health server even during polling for hosting platforms
    httpServer = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', mode: 'polling' }));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise((resolve) => {
      httpServer.listen(config.port, resolve);
    });

    await bot.telegram.deleteWebhook({ drop_pending_updates: true });
    await bot.launch();

    logger.info('Bot running in local polling mode', {
      port: config.port,
    });
  }
}

async function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info(`Received ${signal}. Shutting down gracefully...`);

  try {
    if (bot && !config.useWebhook) {
      bot.stop(signal);
    }
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    logger.info('Shutdown complete');
    process.exit(0);
  } catch (err) {
    logger.error('Error during graceful shutdown', { error: err });
    process.exit(1);
  }
}

process.once('SIGINT', () => gracefulShutdown('SIGINT'));
process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', {
    reason: reason instanceof Error ? reason : String(reason),
  });
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception', { error: err });
  process.exit(1);
});

startServer().catch((err) => {
  logger.error('Fatal startup error', { error: err });
  process.exit(1);
});