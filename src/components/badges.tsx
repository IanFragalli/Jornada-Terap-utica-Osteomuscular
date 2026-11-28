import type { RiskLevel } from "@/lib/triage/engine";
import { ROTULO_RISCO } from "@/lib/triage/engine";

const COR: Record<RiskLevel, string> = {
  BAIXO: "bg-emerald-100 text-emerald-800",
  MODERADO: "bg-amber-100 text-amber-800",
  ALTO: "bg-orange-100 text-orange-800",
  MUITO_ALTO: "bg-red-100 text-red-800",
};

export function RiscoBadge({ nivel }: { nivel: RiskLevel }) {
  return <span className={`badge ${COR[nivel]}`}>Risco {ROTULO_RISCO[nivel].toLowerCase()}</span>;
}

export function SugestaoTag() {
  return <span className="badge bg-sky-100 text-sky-800">Sugestão do sistema</span>;
}
