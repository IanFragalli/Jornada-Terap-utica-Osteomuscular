import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { registrarAcesso } from "@/lib/audit";
import { exigirPermissao } from "@/lib/auth/session";
import { PlanoForm } from "./plano-form";

export default async function NovoPlanoPage({ params }: { params: { id: string } }) {
  const user = await exigirPermissao("gerenciarPlano");
  await registrarAcesso(user.id, params.id, "novo-plano");
  const p = await prisma.patient.findUnique({
    where: { id: params.id },
    include: { assessments: { orderBy: { dataAvaliacao: "desc" }, take: 1 }, carePlans: { where: { status: "ATIVO" }, take: 1 } },
  });
  if (!p) notFound();
  if (p.carePlans.length) redirect(`/pacientes/${p.id}/plano`);
  const a = p.assessments[0];
  return (
    <div className="space-y-6">
      <div>
        <p className="muted"><Link href={`/pacientes/${p.id}`} className="hover:underline">{p.nome}</Link></p>
        <h1 className="h1">Novo plano terapêutico</h1>
      </div>
      {a ? (
        <PlanoForm patientId={p.id} abordagemTriagem={a.abordagemDefinida} hoje={new Date().toISOString().slice(0, 10)} />
      ) : (
        <div className="card"><p className="muted">Realize a triagem antes de criar o plano.</p></div>
      )}
    </div>
  );
}
