import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**', 
      },
    ],
  },
  devIndicators: {
    position: 'top-right',
  },
  allowedDevOrigins: [
    '192.168.15.11',
    '192.168.35.180',
    '192.168.35.183',
    '192.168.35.223',
    'localhost',
    '127.0.0.1',
  ],
  output: 'standalone',
  experimental: {
    agentUpgrade: 'security',
    optimizePackageImports: ['motion'],
  },
};

export default nextConfig;
