import { decodeStatementBytes } from '@vyron/core';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

/** Abre o seletor de arquivos e devolve nome e texto do extrato (OFX/CSV), ou null se cancelado. */
export async function pickStatement(): Promise<{ name: string; text: string } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  if (asset.size && asset.size > 5 * 1024 * 1024) throw new Error('Arquivo maior que 5 MB');
  const bytes =
    Platform.OS === 'web' && asset.file ? new Uint8Array(await asset.file.arrayBuffer()) : await new File(asset.uri).bytes();
  return { name: asset.name, text: decodeStatementBytes(bytes) };
}
