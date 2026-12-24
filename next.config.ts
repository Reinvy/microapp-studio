import type { NextConfig } from 'next';
import { securityHeaders } from './src/modules/security/headers';

const globalSecurityHeaders = Object.entries(
  securityHeaders(process.env.NODE_ENV === 'production'),
).map(([key, value]) => ({ key, value }));

const nextConfig: NextConfig = {
  output: 'standalone',
  compress: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['pino', 'postgres'],
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: globalSecurityHeaders,
      },
      {
        source: '/a/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ];
  },
};

export default nextConfig;
