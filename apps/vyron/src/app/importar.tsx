import { formatBRL, type ImportedTx, importKey, parseCsv, parseOfx } from '@vyron/core';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ArrowLeft, Check, FileUp, Square, SquareCheck } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { invalidateFinance, useAccounts, useCategories } from '@/features/finance/api';
import { pickStatement } from '@/features/finance/pickStatement';
import { supabase } from '@/lib/supabase';
import { Button, Card, Chip, Screen, Text } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

type Row = ImportedTx & { key: string; status: 'new' | 'imported' | 'maybe'; selected: boolean; categoryId: string | null };
const normDesc = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\d+/g, '').replace(/\s+/g, ' ').trim();

export default function ImportarScreen() {
  const qc = useQueryClient();
  const accounts = useAccounts();
  const categories = useCategories();
  const [account, setAccount] = useState<string | null>(null);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'danger' | 'success' | 'muted'; text: string } | null>(null);
  const catName = new Map((categories.data ?? []).map((c) => [c.id, c.name]));

  async function analyze(accountId: string, f: { name: string; text: string }) {
    setBusy(true);
    setMessage(null);
    try {
      const isOfx = /<OFX>|<STMTTRN>/i.test(f.text);
      const parsed = isOfx ? { rows: parseOfx(f.text), error: null as string | null } : parseCsv(f.text);
      if (parsed.error || !parsed.rows.length) {
        setRows(null);
        setMessage({ tone: 'danger', text: parsed.error ?? 'Nenhum lançamento encontrado no arquivo.' });
        return;
      }
      const dates = parsed.rows.map((r) => r.date).sort();
      const [existing, manual, learned] = await Promise.all([
        // inclui excluídos: o banco não aceita a mesma chave de novo na mesma conta
        supabase.from('financial_transactions').select('import_key').eq('account_id', accountId).not('import_key', 'is', null).gte('date', dates[0]!).lte('date', dates.at(-1)!),
        supabase
          .from('financial_transactions')
          .select('date, amount_cents, type')
          .eq('account_id', accountId)
          .is('import_key', null)
          .is('deleted_at', null)
          .gte('date', dates[0]!)
          .lte('date', dates.at(-1)!),
        supabase.from('financial_transactions').select('description, category_id').not('category_id', 'is', null).is('deleted_at', null).order('date', { ascending: false }).limit(800),
      ]);
      if (existing.error || manual.error || learned.error) throw new Error('db');
      const done = new Set((existing.data ?? []).map((e) => e.import_key));
      const manualKeys = new Set((manual.data ?? []).map((m) => `${m.date}|${m.type === 'income' ? '+' : '-'}${Number(m.amount_cents)}`));
      const catByDesc = new Map<string, string>();
      for (const l of learned.data ?? []) {
        const k = normDesc(l.description);
        if (!catByDesc.has(k)) catByDesc.set(k, l.category_id);
      }
      const seen = new Map<string, number>();
      setRows(
        parsed.rows.map((r) => {
          // Dois lançamentos idênticos no mesmo dia (ex.: dois cafés) ganham chaves diferentes.
          const base = importKey(r);
          const n = (seen.get(base) ?? 0) + 1;
          seen.set(base, n);
          const key = n === 1 ? base : `${base}#${n}`;
          const status: Row['status'] = done.has(key) ? 'imported' : manualKeys.has(`${r.date}|${r.amountCents > 0 ? '+' : '-'}${Math.abs(r.amountCents)}`) ? 'maybe' : 'new';
          return { ...r, key, status, selected: status === 'new', categoryId: catByDesc.get(normDesc(r.description)) ?? null };
        }),
      );
    } catch {
      setMessage({ tone: 'danger', text: 'Não foi possível conferir o extrato. Verifique a conexão.' });
    } finally {
      setBusy(false);
    }
  }

  async function choose() {
    setMessage(null);
    try {
      const f = await pickStatement();
      if (!f) return;
      setFile(f);
      if (account) await analyze(account, f);
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof Error && e.message.includes('5 MB') ? e.message : 'Não foi possível ler o arquivo.' });
    }
  }

  async function importSelected() {
    if (!rows || !account) return;
    const chosen = rows.filter((r) => r.selected && r.status !== 'imported');
    if (!chosen.length) return;
    setBusy(true);
    const { error } = await supabase.from('financial_transactions').insert(
      chosen.map((r) => ({
        type: r.amountCents > 0 ? 'income' : 'expense',
        amount_cents: Math.abs(r.amountCents),
        description: r.description,
        date: r.date,
        account_id: account,
        category_id: r.categoryId,
        import_key: r.key,
      })),
    );
    setBusy(false);
    if (error) {
      setMessage({ tone: 'danger', text: error.code === '23505' ? 'Algum lançamento já tinha sido importado. Analise o arquivo de novo.' : 'Não foi possível importar.' });
      return;
    }
    await invalidateFinance(qc);
    setMessage({ tone: 'success', text: `${chosen.length} lançamento${chosen.length === 1 ? '' : 's'} importado${chosen.length === 1 ? '' : 's'}.` });
    setRows(null);
    setFile(null);
  }

  const toggle = (key: string) => setRows((rs) => rs?.map((r) => (r.key === key && r.status !== 'imported' ? { ...r, selected: !r.selected } : r)) ?? null);
  const selected = rows?.filter((r) => r.selected) ?? [];
  const net = selected.reduce((s, r) => s + r.amountCents, 0);

  return (
    <Screen title="Importar extrato">
      <Text variant="caption" tone="muted">
        Baixe o extrato no app do banco em OFX (recomendado) ou CSV e escolha o arquivo aqui. Nada é enviado para IA; o arquivo é lido no próprio aparelho.
      </Text>

      <Card title="1. Conta do extrato">
        {accounts.isPending ? <ActivityIndicator color={colors.accent} /> : null}
        <View style={styles.chips}>
          {(accounts.data ?? []).map((a) => (
            <Chip
              key={a.id}
              label={a.name}
              selected={account === a.id}
              onPress={() => {
                setAccount(a.id);
                if (file) void analyze(a.id, file);
              }}
            />
          ))}
        </View>
        {accounts.data?.length === 0 ? <Text tone="muted">Cadastre uma conta antes.</Text> : null}
      </Card>

      <Card title="2. Arquivo">
        <Button label={file ? `Trocar arquivo (${file.name})` : 'Escolher arquivo OFX ou CSV'} variant="secondary" icon={FileUp} onPress={choose} />
        {!account && file ? <Text variant="caption" tone="muted">Escolha a conta acima.</Text> : null}
      </Card>

      {busy ? <ActivityIndicator color={colors.accent} /> : null}
      {message ? <Text tone={message.tone}>{message.text}</Text> : null}

      {rows ? (
        <Card title={`3. Revisar (${rows.length})`}>
          <Text variant="caption" tone="faint">
            Desmarque o que não quiser. "Já importado" não entra de novo; "talvez duplicado" é um lançamento manual com mesma data e valor.
          </Text>
          {rows.map((r) => (
            <Pressable key={r.key} accessibilityRole="checkbox" accessibilityState={{ checked: r.selected, disabled: r.status === 'imported' }} onPress={() => toggle(r.key)} style={styles.row}>
              {r.selected ? <SquareCheck color={colors.accent} size={20} /> : <Square color={colors.textFaint} size={20} />}
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} tone={r.status === 'imported' ? 'faint' : 'default'}>
                  {r.description}
                </Text>
                <Text variant="caption" tone={r.status === 'maybe' ? 'danger' : 'faint'}>
                  {r.date.slice(8, 10)}/{r.date.slice(5, 7)}
                  {r.categoryId ? ` · ${catName.get(r.categoryId) ?? ''}` : ''}
                  {r.status === 'imported' ? ' · já importado' : r.status === 'maybe' ? ' · talvez duplicado' : ''}
                </Text>
              </View>
              <Text tone={r.amountCents > 0 ? 'success' : 'default'}>
                {r.amountCents > 0 ? '+ ' : '− '}
                {formatBRL(Math.abs(r.amountCents))}
              </Text>
            </Pressable>
          ))}
          <Text variant="caption" tone="muted">
            {selected.length} selecionado{selected.length === 1 ? '' : 's'} · efeito no saldo {net < 0 ? '−' : '+'} {formatBRL(Math.abs(net))}
          </Text>
          <Text variant="caption" tone="faint">
            Categorias sugeridas pelo que você já lançou com a mesma descrição. Para mudar depois, toque no lançamento em Lançamentos.
          </Text>
          <Button label={`Importar ${selected.length}`} icon={Check} disabled={!selected.length || busy} loading={busy} onPress={importSelected} />
        </Card>
      ) : null}

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/financas'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
});
