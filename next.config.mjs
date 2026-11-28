/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // react-pdf roda só no servidor (rotas de exportação em PDF)
    serverComponentsExternalPackages: ["@react-pdf/renderer"],
  },
};

export default nextConfig;
