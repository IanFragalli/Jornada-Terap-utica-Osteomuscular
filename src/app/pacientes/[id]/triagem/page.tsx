import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { registrarAcesso } from "@/lib/audit";
import { exigirPermissao } from "@/lib/auth/session";
import { TriagemWizard } from "./wizard";

export default async function TriagemPage({ params }: { params: { id: string } }) {
  const user = await exigirPermissao("registrarTriagem");
  await registrarAcesso(user.id, params.id, "triagem");
  const p = await prisma.patient.findUnique({ where: { id: params.id }, include: { fraturas: true } });
  if (!p) notFound();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="h1">Triagem clínica</h1>
        <p className="muted">{p.nome}</p>
      </div>
      <TriagemWizard
        paciente={{
          id: p.id,
          nome: p.nome,
          sexo: p.sexo,
          dataNascimento: p.dataNascimento.toISOString(),
          pesoKg: p.pesoKg,
          alturaCm: p.alturaCm,
          historicoFamiliarFratura: p.historicoFamiliarFratura,
          tabagismo: p.tabagismo,
          corticoideUso: p.corticoideUso,
          corticoideDoseMgDia: p.corticoideDoseMgDia,
          corticoideMeses: p.corticoideMeses,
          menopausa: p.menopausa,
          idadeMenopausa: p.idadeMenopausa,
          quedasUltimos12m: p.quedasUltimos12m,
          fraturas: p.fraturas.map((f) => ({ local: f.local, data: f.data.toISOString(), mecanismo: f.mecanismo })),
        }}
      />
    </div>
  );
}
