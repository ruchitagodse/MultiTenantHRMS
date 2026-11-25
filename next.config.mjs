import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const withPWA = await (async () => {
  try {
    const { default: withPWAInit } = await import('next-pwa');
    return withPWAInit({
      dest: 'public',
      disable: process.env.NODE_ENV === 'development',
      register: true,
      skipWaiting: true
    });
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ERR_MODULE_NOT_FOUND'
    ) {
      console.warn('[next.config] next-pwa is not installed; continuing without PWA support.');
      return (config) => config;
    }

    throw error;
  }
})();

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {},
  async rewrites() {
    return {
      beforeFiles: process.env.NODE_ENV === 'development'
        ? [{ source: '/sw.js', destination: '/api/dev/service-worker' }]
        : [],
      afterFiles: [],
      fallback: []
    };
  },
  allowedDevOrigins: ['172.23.48.1'],
  serverExternalPackages: ['@prisma/client', 'prisma'],
  turbopack: {
    root: __dirname
  }
};

export default withPWA(nextConfig);

