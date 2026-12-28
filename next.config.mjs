/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
  serverExternalPackages: ['pg', 'bcryptjs'],
};
export default nextConfig;
