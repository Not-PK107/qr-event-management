import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultBackend =
  process.env.NODE_ENV === 'production'
    ? 'https://event-api-50049373298.development.catalystappsail.in'
    : 'http://localhost:3002';
const backendUrl = process.env.BACKEND_PROXY_URL || defaultBackend;

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  images: {
    unoptimized: true
  },
  async rewrites() {
    return [
      {
        source: '/__catalyst/:path*',
        destination: `${backendUrl}/__catalyst/:path*`
      },
      {
        source: '/baas/:path*',
        destination: `${backendUrl}/baas/:path*`
      }
    ];
  }
};

export default nextConfig;
