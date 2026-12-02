import { MEAL_LABEL, MEALS, type Meal } from '@vyron/core';
import { router } from 'expo-router';
import { ArrowLeft, Plus, Star, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useArchivePlanItem, useDeleteSavedMeal, usePlan, useSavedMeals, useSavePlanItem } from '@/features/nutrition/api';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

export default function PlanoScreen() {
  const plan = usePlan();
  const saved = useSavedMeals();
  const archive = useArchivePlanItem();
  const delSaved = useDeleteSavedMeal();
  const [adding, setAdding] = useState<Meal | null>(null);

  return (
    <Screen title="Plano alimentar">
      <Text variant="caption" tone="muted">
        Cadastre o cardápio da sua nutricionista, item por item (ex.: "2 ovos mexidos + 1 fatia de pão integral"). No diário você marca o que seguiu, e o resumo da semana mostra a
        adesão.
      </Text>
      {plan.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {plan.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}

      {MEALS.map((meal) => {
        const items = (plan.data ?? []).filter((p) => p.meal === meal);
        return (
          <Card
            key={meal}
            title={MEAL_LABEL[meal]}
            right={
              <Pressable accessibilityRole="button" accessibilityLabel={`Adicionar item em ${MEAL_LABEL[meal]}`} onPress={() => setAdding(adding === meal ? null : meal)} hitSlop={8}>
                <Plus color={colors.accent} size={20} />
              </Pressable>
            }
          >
            {items.map((it) => (
              <View key={it.id} style={styles.row}>
                <Text style={{ flex: 1 }}>
                  {it.description}
                  {it.saved_meal_id ? (
                    <Text variant="caption" tone="faint">
                      {'  '}★ {saved.data?.find((s) => s.id === it.saved_meal_id)?.name}
                    </Text>
                  ) : null}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remover ${it.description}`}
                  onPress={() => confirmAction('Remover do plano', `Remover "${it.description}"?`, 'Remover', () => archive.mutate(it.id))}
                  hitSlop={8}
                >
                  <Trash2 color={colors.textMuted} size={16} />
                </Pressable>
              </View>
            ))}
            {items.length === 0 && adding !== meal ? (
              <Text variant="caption" tone="faint">
                Nada no plano.
              </Text>
            ) : null}
            {adding === meal ? <NewItem meal={meal} position={items.length} onDone={() => setAdding(null)} /> : null}
          </Card>
        );
      })}

      {saved.data?.length ? (
        <Card title="Refeições favoritas">
          {saved.data.map((s) => (
            <View key={s.id} style={styles.row}>
              <Star color={colors.warning} size={16} />
              <Text style={{ flex: 1 }}>
                {s.name}
                <Text variant="caption" tone="faint">
                  {'  '}
                  {s.saved_meal_items.length} alimento{s.saved_meal_items.length === 1 ? '' : 's'}
                </Text>
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Excluir favorita ${s.name}`}
                onPress={() => confirmAction('Excluir favorita', `Excluir "${s.name}"? O que já foi registrado no diário continua.`, 'Excluir', () => delSaved.mutate(s.id))}
                hitSlop={8}
              >
                <Trash2 color={colors.textMuted} size={16} />
              </Pressable>
            </View>
          ))}
          <Text variant="caption" tone="faint">
            Para criar uma favorita, registre a refeição no diário e toque em "Salvar esta refeição como favorita".
          </Text>
        </Card>
      ) : null}

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/alimentacao'))} />
    </Screen>
  );
}

function NewItem({ meal, position, onDone }: { meal: Meal; position: number; onDone: () => void }) {
  const save = useSavePlanItem();
  const saved = useSavedMeals();
  const [text, setText] = useState('');
  const [link, setLink] = useState<string | null>(null);
  return (
    <View style={{ gap: space.sm }}>
      <TextField label="Item do plano" value={text} onChangeText={setText} maxLength={300} placeholder="Ex.: 1 banana + 30 g de aveia" />
      {saved.data?.length ? (
        <>
          <Text variant="caption" tone="muted">
            Ligar a uma favorita (opcional): ao marcar "segui", oferece registrar no diário
          </Text>
          <View style={styles.chips}>
            {saved.data.map((s) => (
              <Chip key={s.id} label={`★ ${s.name}`} selected={link === s.id} onPress={() => setLink(link === s.id ? null : s.id)} />
            ))}
          </View>
        </>
      ) : null}
      {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      <View style={styles.actions}>
        <Button label="Cancelar" variant="ghost" compact onPress={onDone} />
        <Button
          label="Adicionar"
          compact
          disabled={!text.trim()}
          loading={save.isPending}
          onPress={() => save.mutate({ id: null, item: { meal, description: text.trim(), saved_meal_id: link, position } }, { onSuccess: onDone })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actions: { flexDirection: 'row', gap: space.md, justifyContent: 'flex-end' },
});
