"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { ROTULO_ROLE } from "@/lib/auth/roles";

import { pode } from "@/lib/auth/roles";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/pacientes", label: "Pacientes" },
  { href: "/agenda", label: "Agenda", permissao: "verPaciente" as const },
];

export function Nav() {
  const { data } = useSession();
  const path = usePathname();
  if (!data?.user || path === "/login") return null;
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
        <Link href="/" className="font-semibold text-teal-800">Jornada Óssea e Muscular</Link>
        <nav className="flex gap-4 text-sm">
          {LINKS.filter((l) => !l.permissao || pode(data.user.role, l.permissao)).map((l) => (
            <Link key={l.href} href={l.href} className={(l.href === "/" ? path === "/" : path.startsWith(l.href)) ? "font-semibold text-teal-800" : "text-slate-600 hover:text-slate-900"}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <span className="text-slate-600">{data.user.name} · {ROTULO_ROLE[data.user.role]}</span>
          <button className="btn-secondary px-3 py-1" onClick={() => signOut({ callbackUrl: "/login" })}>Sair</button>
        </div>
      </div>
    </header>
  );
}
