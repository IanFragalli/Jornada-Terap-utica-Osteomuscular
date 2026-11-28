"use client";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);
    const fd = new FormData(e.currentTarget);
    const res = await signIn("credentials", { email: fd.get("email"), senha: fd.get("senha"), redirect: false });
    setCarregando(false);
    if (res?.error) return setErro("E-mail ou senha inválidos");
    router.push(params.get("callbackUrl") ?? "/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card mx-auto mt-16 max-w-sm space-y-4">
      <div>
        <h1 className="h1">Entrar</h1>
        <p className="muted">Jornada Terapêutica Óssea e Muscular</p>
      </div>
      <div>
        <label className="label" htmlFor="email">E-mail</label>
        <input className="input" id="email" name="email" type="email" required autoComplete="username" />
      </div>
      <div>
        <label className="label" htmlFor="senha">Senha</label>
        <input className="input" id="senha" name="senha" type="password" required autoComplete="current-password" />
      </div>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      <button className="btn-primary w-full" disabled={carregando}>{carregando ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
