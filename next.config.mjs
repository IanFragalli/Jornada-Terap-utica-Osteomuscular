/**
 * Cabeçalhos de segurança (revisão da etapa 10): HTTPS obrigatório, sem incorporação
 * em iframes de terceiros, sem adivinhação de tipo de conteúdo, sem vazar URLs com
 * ids de paciente para outros sites e sem acesso a câmera/microfone/localização.
 * Prontuário nunca vai para cache compartilhado.
 */
const cabecalhosSeguranca = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  experimental: {
    // react-pdf roda só no servidor (rotas de exportação em PDF)
    serverComponentsExternalPackages: ["@react-pdf/renderer"],
  },
  async headers() {
    return [
      { source: "/:path*", headers: cabecalhosSeguranca },
      { source: "/pacientes/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
    ];
  },
};

export default nextConfig;
