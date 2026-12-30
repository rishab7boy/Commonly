import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';
import { resolveDrizzleDbCredentials } from './drizzleUrl.ts';

dotenv.config();

const dbCredentials = resolveDrizzleDbCredentials(process.env);

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials,
  verbose: true,
});
