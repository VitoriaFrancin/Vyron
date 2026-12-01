/** Divide um texto em pedaços de no máximo `size` caracteres (para armazenamentos com limite por item). */
export function splitChunks(value: string, size: number): string[] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError('Tamanho do pedaço inválido');
  if (value === '') return [''];
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += size) chunks.push(value.slice(i, i + size));
  return chunks;
}
