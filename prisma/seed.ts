import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Usuários de DEMONSTRAÇÃO para ambiente local. Não usar em produção.
const usuarios: { nome: string; email: string; role: Role; registro?: string }[] = [
  { nome: "Administrador", email: "admin@jornada.local", role: "ADMIN" },
  { nome: "Dr. Médico Demo", email: "medico@jornada.local", role: "MEDICO", registro: "CRM-SP 000000" },
  { nome: "Nutricionista Demo", email: "nutri@jornada.local", role: "NUTRICIONISTA" },
  { nome: "Fisioterapeuta Demo", email: "fisio@jornada.local", role: "FISIOTERAPEUTA" },
  { nome: "Educador Físico Demo", email: "edfisico@jornada.local", role: "EDUCADOR_FISICO" },
];

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Seed de demonstração não roda em produção");
  const senhaHash = await bcrypt.hash("jornada123", 10);
  for (const u of usuarios) {
    await prisma.user.upsert({ where: { email: u.email }, update: {}, create: { ...u, senhaHash } });
  }
  console.log(`Seed: ${usuarios.length} usuários (senha: jornada123)`);
}

main().finally(() => prisma.$disconnect());
