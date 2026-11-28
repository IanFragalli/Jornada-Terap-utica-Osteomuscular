import type { AgendaView } from "@/app/pacientes/[id]/multidisciplinar/agenda-item";
import { ROTULO_FRENTE, type Frente } from "./multidisciplinar";

type AppointmentRow = {
  id: string;
  frente: string;
  descricao: string;
  diaDoPlano: number;
  dataPrevista: Date;
  status: AgendaView["status"];
  responsavelId: string | null;
  responsavel: { nome: string } | null;
  observacoes: string | null;
  patient?: { id: string; nome: string };
};

export function agendaView(a: AppointmentRow): AgendaView {
  return {
    id: a.id,
    paciente: a.patient,
    frente: a.frente,
    frenteRotulo: ROTULO_FRENTE[a.frente as Frente],
    descricao: a.descricao,
    diaDoPlano: a.diaDoPlano,
    dataPrevista: a.dataPrevista.toISOString(),
    status: a.status,
    responsavelId: a.responsavelId,
    responsavel: a.responsavel?.nome ?? null,
    observacoes: a.observacoes,
  };
}
