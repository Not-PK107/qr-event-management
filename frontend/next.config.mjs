import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendUrl = process.env.BACKEND_PROXY_URL || 'http://localhost:3002';

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  images: {
    unoptimized: true
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendUrl}/api/v1/:path*`
      },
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
