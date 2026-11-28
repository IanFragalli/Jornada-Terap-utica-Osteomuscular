export { default } from "next-auth/middleware";

// Tudo exige login, exceto a tela de login e a API de autenticação.
export const config = { matcher: ["/((?!login|api/auth|_next/static|_next/image|favicon.ico).*)"] };
