/**
 * Utility script (`npm run use-postgres`) to switch Prisma's datasource
 * provider in `prisma/schema.prisma` from SQLite to PostgreSQL (Neon) and
 * enable the `driverAdapters` preview feature.
 */
const fs = require('fs');
const path = require('path');

const schemaPath = path.join(__dirname, '../prisma/schema.prisma');
let schema = fs.readFileSync(schemaPath, 'utf8');

// Update datasource provider and uncomment driverAdapters for serverless Postgres.
schema = schema.replace(/provider\s*=\s*"sqlite"/g, 'provider = "postgresql"');
schema = schema.replace(/\/\/\s*previewFeatures\s*=\s*\["driverAdapters"\]/g, 'previewFeatures = ["driverAdapters"]');

fs.writeFileSync(schemaPath, schema);
console.log('✅ Switched schema.prisma to PostgreSQL');