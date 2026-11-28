import { exigirPermissao } from "@/lib/auth/session";
import { PacienteForm } from "./paciente-form";

export default async function NovoPacientePage() {
  await exigirPermissao("cadastrarPaciente");
  return (
    <div className="space-y-6">
      <h1 className="h1">Cadastro de paciente</h1>
      <PacienteForm />
    </div>
  );
}
