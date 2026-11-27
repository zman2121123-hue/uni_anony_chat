'use strict';

const { createClient } = require('@supabase/supabase-js');
const config = require('./env');
const logger = require('../utils/logger');

const supabase = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
  db: {
    schema: 'public',
  },
});

async function testDatabaseConnection() {
  const { error } = await supabase
    .from('universities')
    .select('id', { count: 'exact', head: true });

  if (error) {
    logger.error('Supabase connection test failed', {
      code: error.code,
      message: error.message,
    });
    throw new Error(
      `Supabase connection or schema check failed (${error.message}). Ensure you ran 001_initial_schema.sql in Supabase.`
    );
  }

  logger.info('Supabase PostgreSQL connection verified');
}

module.exports = {
  supabase,
  testDatabaseConnection,
};