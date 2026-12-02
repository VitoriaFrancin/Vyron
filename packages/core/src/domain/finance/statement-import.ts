// Leitura de extratos bancários: OFX (padrão dos bancos brasileiros) e CSV (formato livre com cabeçalho).

export type ImportedTx = { date: string; amountCents: number; description: string; externalId: string | null };

const pad = (n: number) => String(n).padStart(2, '0');

/** "1.234,56" | "-120,50" | "1234.56" | "R$ 50" → centavos com sinal. */
export function parseAmount(raw: string): number | null {
  let s = raw.trim().replace(/R\$\s?/i, '').replace(/\s/g, '');
  const negative = /^-|^\(.*\)$|-$/.test(s);
  s = s.replace(/[()+-]/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.'); // formato brasileiro
  else s = s.replace(/,/g, ''); // formato com ponto decimal
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [int, frac = ''] = s.split('.');
  const cents = Number(int) * 100 + Number(frac.padEnd(2, '0'));
  return negative ? -cents : cents;
}

/** "01/12/2026" | "2026-12-01" | "01/12/26" → "2026-12-01". */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const y = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${y}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  }
  return null;
}

/** OFX (SGML ou XML): lê cada <STMTTRN>. */
export function parseOfx(text: string): ImportedTx[] {
  const out: ImportedTx[] = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  for (const b of blocks) {
    const body = b.split(/<\/STMTTRN>/i)[0]!;
    const tag = (name: string) => new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(body)?.[1]?.trim() ?? null;
    const dt = tag('DTPOSTED');
    const amt = tag('TRNAMT');
    if (!dt || !amt) continue;
    const date = `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`;
    const cents = parseAmount(amt.includes(',') ? amt : amt.replace(/^(-?\d+)\.(\d+)$/, (_, i: string, f: string) => `${i},${f}`));
    if (cents === null || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const description = (tag('MEMO') ?? tag('NAME') ?? '').replace(/\s+/g, ' ').trim() || 'Sem descrição';
    out.push({ date, amountCents: cents, description: description.slice(0, 200), externalId: tag('FITID') });
  }
  return out;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === sep && !quoted) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/**
 * CSV com cabeçalho. Reconhece colunas de data, descrição e valor (ou entrada/saída separadas).
 * Separador ';' ou ','. Retorna erro legível se não achar as colunas.
 */
export function parseCsv(text: string): { rows: ImportedTx[]; error: string | null } {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) return { rows: [], error: 'Arquivo vazio' };
  const sep = (lines[0]!.match(/;/g)?.length ?? 0) >= (lines[0]!.match(/,/g)?.length ?? 0) ? ';' : ',';
  const header = splitCsvLine(lines[0]!, sep).map(norm);
  const find = (...names: string[]) => header.findIndex((h) => names.some((n) => h === n || h.startsWith(n)));
  const iDate = find('data', 'date', 'dt');
  const iDesc = find('descricao', 'historico', 'lancamento', 'description', 'memo', 'estabelecimento', 'titulo');
  const iAmount = find('valor', 'amount', 'quantia');
  const iIn = find('entrada', 'credito');
  const iOut = find('saida', 'debito');
  const iId = find('identificador', 'id');
  if (iDate < 0 || iDesc < 0 || (iAmount < 0 && iIn < 0 && iOut < 0)) {
    return { rows: [], error: 'Não encontrei as colunas de data, descrição e valor no cabeçalho' };
  }
  const rows: ImportedTx[] = [];
  for (const line of lines.slice(1)) {
    const c = splitCsvLine(line, sep);
    const date = parseDate(c[iDate] ?? '');
    let cents: number | null = null;
    if (iAmount >= 0) cents = parseAmount(c[iAmount] ?? '');
    else {
      const inc = iIn >= 0 ? parseAmount(c[iIn] ?? '') : null;
      const out = iOut >= 0 ? parseAmount(c[iOut] ?? '') : null;
      cents = inc ? Math.abs(inc) : out ? -Math.abs(out) : null;
    }
    if (!date || cents === null || cents === 0) continue;
    rows.push({ date, amountCents: cents, description: (c[iDesc] ?? '').slice(0, 200) || 'Sem descrição', externalId: iId >= 0 ? c[iId] || null : null });
  }
  return { rows, error: rows.length ? null : 'Nenhuma linha válida encontrada' };
}

/** Chave para evitar importar o mesmo lançamento duas vezes na mesma conta. */
export function importKey(t: ImportedTx): string {
  return t.externalId ? `id:${t.externalId}` : `${t.date}|${t.amountCents}|${norm(t.description).replace(/\s+/g, ' ')}`;
}

/**
 * Decodifica o arquivo do extrato. Tenta UTF-8; se houver byte inválido, usa Windows-1252/Latin-1
 * (comum em OFX de bancos brasileiros). Sem depender de TextDecoder, que não existe em todo motor JS.
 */
export function decodeStatementBytes(bytes: Uint8Array): string {
  let out = '';
  let i = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  const start = i;
  while (i < bytes.length) {
    const b = bytes[i]!;
    let cp = -1;
    let n = 0;
    if (b < 0x80) (cp = b), (n = 1);
    else if (b >= 0xc2 && b <= 0xdf) (cp = b & 0x1f), (n = 2);
    else if (b >= 0xe0 && b <= 0xef) (cp = b & 0x0f), (n = 3);
    else if (b >= 0xf0 && b <= 0xf4) (cp = b & 0x07), (n = 4);
    if (cp < 0 || i + n > bytes.length) return latin1(bytes, start);
    for (let k = 1; k < n; k++) {
      const c = bytes[i + k]!;
      if ((c & 0xc0) !== 0x80) return latin1(bytes, start);
      cp = (cp << 6) | (c & 0x3f);
    }
    out += String.fromCodePoint(cp);
    i += n;
  }
  return out;
}

// Windows-1252 nas posições 0x80–0x9F (aspas curvas, travessão, €); o resto é Latin-1.
const CP1252: Record<number, string> = { 0x80: '€', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x96: '–', 0x97: '—' };
function latin1(bytes: Uint8Array, start: number): string {
  let out = '';
  for (let i = start; i < bytes.length; i++) out += CP1252[bytes[i]!] ?? String.fromCharCode(bytes[i]!);
  return out;
}
