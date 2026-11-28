"use client";

import { useState, useTransition } from "react";
import { gerarAgendaDoPlano } from "./actions";

export function GerarAgendaBotao({ planoId, podeGerar }: { planoId: string; podeGerar: boolean }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();
  return (
    <div className="space-y-2">
      <p className="muted">Este plano ainda não tem agenda de reavaliações.</p>
      {podeGerar && (
        <button className="btn-primary" disabled={pendente} onClick={() => startTransition(async () => { const r = await gerarAgendaDoPlano(planoId); if (!r.ok) setErro(r.erro); })}>
          Gerar agenda de reavaliações
        </button>
      )}
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </div>
  );
}
