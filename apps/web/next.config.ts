import type { NextConfig } from 'next';

const appVersion =
  process.env.NEXT_PUBLIC_APP_VERSION && process.env.NEXT_PUBLIC_APP_VERSION.trim().length > 0
    ? process.env.NEXT_PUBLIC_APP_VERSION.trim()
    : new Date().toISOString().slice(0, 10);

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_VERSION: appVersion,
  },
  transpilePackages: ['@ycomm/config', '@ycomm/kernel'],
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'ws', 'ip2region', 'nodemailer'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
