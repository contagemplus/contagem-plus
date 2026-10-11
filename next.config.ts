import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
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
    'localhost',
    '127.0.0.1',
  ],
  output: 'standalone',
};

export default nextConfig;
