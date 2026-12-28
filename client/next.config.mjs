const nextConfig = {
  devIndicators: false,
  // Shared files can have 25 MB. By default Next.js cuts requests off after 10 MB when it passes them on.
  experimental: { proxyClientMaxBodySize: '26mb' },
  async rewrites() {
    return [{ source: '/api/:path*', destination: 'http://localhost:4000/api/:path*' }];
  },
};

export default nextConfig;
