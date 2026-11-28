import path from 'path';
import { fileURLToPath } from 'url';

// Resolve the current directory in ESM (equivalent to CommonJS __dirname).
const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Next.js configuration for the ERP portal.
 * @type {import('next').NextConfig}
 */
const nextConfig = {
    // Allow local network devices (e.g. phones on the same LAN) to access the dev server.
    allowedDevOrigins: ['192.168.1.*']
};

export default nextConfig;
