import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { space } from '@/ui/tokens';

/** Texto da IA com formatação leve: **negrito**, listas com "-", "•" ou "1." e parágrafos. */
const LIST = /^\s*([-•*]|\d+[.)])\s+(.*)$/;

export function MessageText({ content }: { content: string }) {
  // Agrupa linhas seguidas de lista; o resto vira parágrafo (linhas em branco separam parágrafos).
  const groups: { list: boolean; lines: string[] }[] = [];
  for (const raw of content.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      groups.push({ list: false, lines: [] });
      continue;
    }
    const isList = LIST.test(line);
    const last = groups.at(-1);
    if (last && last.list === isList && last.lines.length) last.lines.push(line);
    else groups.push({ list: isList, lines: [line] });
  }
  return (
    <View style={{ gap: space.sm }}>
      {groups
        .filter((g) => g.lines.length)
        .map((g, i) =>
          g.list ? (
            <View key={i} style={{ gap: 4 }}>
              {g.lines.map((l, j) => {
                const m = LIST.exec(l)!;
                return (
                  <View key={j} style={styles.item}>
                    <Text tone="accent" style={styles.bullet}>
                      {/\d/.test(m[1]!) ? m[1] : '•'}
                    </Text>
                    <Inline text={m[2]!} />
                  </View>
                );
              })}
            </View>
          ) : (
            <Inline key={i} text={g.lines.join('\n')} />
          ),
        )}
    </View>
  );
}

function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={{ flex: 1 }}>
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? (
          <Text key={i} variant="label" style={{ fontSize: 16 }}>
            {p.slice(2, -2)}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  bullet: { width: 16 },
});
