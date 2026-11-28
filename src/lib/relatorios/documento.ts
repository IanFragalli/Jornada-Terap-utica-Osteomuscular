/**
 * Modelo de documento neutro (sem dependência de PDF): os compositores montam
 * blocos e o componente de PDF só os desenha. Assim o conteúdo é testável.
 */
export type Bloco =
  | { tipo: "secao"; titulo: string; nota?: string }
  | { tipo: "paragrafo"; texto: string }
  | { tipo: "campos"; itens: [string, string][] }
  | { tipo: "lista"; itens: string[] }
  | { tipo: "tabela"; colunas: string[]; larguras?: number[]; linhas: string[][]; vazio?: string }
  | { tipo: "aviso"; nivel: "info" | "alerta" | "sugestao"; texto: string };

export interface Documento {
  titulo: string;
  subtitulo: string;
  identificacao: [string, string][];
  blocos: Bloco[];
  rodape: string;
  /** Usado no nome do arquivo. */
  arquivo: string;
}

export const RODAPE_CONFIDENCIAL =
  "Documento confidencial com dados pessoais de saúde (LGPD, Lei 13.709/2018). Uso restrito à assistência ao paciente.";

export const secao = (titulo: string, nota?: string): Bloco => ({ tipo: "secao", titulo, nota });
export const paragrafo = (texto: string): Bloco => ({ tipo: "paragrafo", texto });
export const campos = (itens: [string, string | null | undefined][]): Bloco => ({ tipo: "campos", itens: itens.filter((x): x is [string, string] => !!x[1]) });
export const lista = (itens: string[]): Bloco => ({ tipo: "lista", itens });
export const tabela = (colunas: string[], linhas: string[][], vazio = "Nenhum registro.", larguras?: number[]): Bloco => ({ tipo: "tabela", colunas, linhas, vazio, larguras });
export const aviso = (nivel: "info" | "alerta" | "sugestao", texto: string): Bloco => ({ tipo: "aviso", nivel, texto });
