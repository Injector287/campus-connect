/**
 * Utility script (`npm run use-sqlite`) to switch Prisma's datasource
 * provider in `prisma/schema.prisma` from PostgreSQL to local SQLite and
 * comment out the `driverAdapters` preview feature.
 */
const fs = require('fs');
const path = require('path');

const schemaPath = path.join(__dirname, '../prisma/schema.prisma');
let schema = fs.readFileSync(schemaPath, 'utf8');

// Update datasource provider and disable driverAdapters for local SQLite dev.
schema = schema.replace(/provider\s*=\s*"postgresql"/g, 'provider = "sqlite"');
schema = schema.replace(/previewFeatures\s*=\s*\["driverAdapters"\]/g, '// previewFeatures = ["driverAdapters"]');

fs.writeFileSync(schemaPath, schema);
console.log('✅ Switched schema.prisma to SQLite');