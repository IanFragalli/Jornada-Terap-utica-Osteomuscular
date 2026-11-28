import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { registrarAcesso } from "@/lib/audit";
import { exigirPermissao } from "@/lib/auth/session";
import { ROTULO_MOMENTO } from "@/lib/clinical/jornada-exames";
import { PrescricaoForm } from "./prescricao-form";

export default async function NovaPrescricaoPage({ params }: { params: { id: string } }) {
  const user = await exigirPermissao("prescrever");
  await registrarAcesso(user.id, params.id, "nova-prescricao");
  const p = await prisma.patient.findUnique({
    where: { id: params.id },
    include: { carePlans: { where: { status: "ATIVO" }, take: 1 }, examOrders: { orderBy: [{ momento: "asc" }, { nome: "asc" }] } },
  });
  if (!p) notFound();
  return (
    <div className="space-y-6">
      <div>
        <p className="muted"><Link href={`/pacientes/${p.id}`} className="hover:underline">{p.nome}</Link></p>
        <h1 className="h1">Nova prescrição</h1>
      </div>
      {!p.carePlans[0] ? (
        <div className="card"><p className="muted">Crie o plano terapêutico antes de prescrever.</p></div>
      ) : (
        <PrescricaoForm patientId={p.id} exames={p.examOrders.map((e) => ({ id: e.id, nome: e.nome, momento: ROTULO_MOMENTO[e.momento], status: e.status }))} />
      )}
    </div>
  );
}
