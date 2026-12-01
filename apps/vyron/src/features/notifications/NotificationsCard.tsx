import { Bell, Send } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { Button, Card, Chip, Text } from '@/ui/components';

import { currentPermission, enablePush, sendTestPush } from './push';

type Msg = { text: string; tone: 'muted' | 'danger' | 'success' };

export function NotificationsCard() {
  const [permission, setPermission] = useState<'granted' | 'denied' | 'undetermined' | null>(null);
  const [registered, setRegistered] = useState(false);
  const [busy, setBusy] = useState<'enable' | 'test' | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);

  useEffect(() => {
    void currentPermission().then(setPermission);
  }, []);

  if (Platform.OS !== 'android') {
    return (
      <Card title="Notificações">
        <Text tone="muted">Por enquanto as notificações funcionam só no app Android.</Text>
      </Card>
    );
  }

  async function enable() {
    setBusy('enable');
    setMsg(null);
    try {
      const result = await enablePush();
      setPermission(await currentPermission());
      if (result.kind === 'registered') {
        setRegistered(true);
        setMsg({ text: 'Aparelho registrado.', tone: 'success' });
      } else if (result.kind === 'denied') {
        setMsg({ text: 'Permissão negada. Libere nas configurações do Android.', tone: 'danger' });
      } else if (result.kind === 'not-configured') {
        setMsg({ text: 'Este build ainda não tem o Firebase configurado.', tone: 'danger' });
      }
    } catch {
      setMsg({ text: 'Não foi possível registrar o aparelho. Verifique a conexão.', tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  async function test() {
    setBusy('test');
    setMsg(null);
    try {
      const { sent, failed } = await sendTestPush();
      setMsg(
        sent > 0
          ? { text: `Enviada para ${sent} aparelho(s).`, tone: 'success' }
          : { text: `Nenhum envio concluído (${failed} falha(s)).`, tone: 'danger' },
      );
    } catch {
      setMsg({ text: 'O servidor não conseguiu enviar. As credenciais do Firebase podem estar faltando.', tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card
      title="Notificações"
      right={<Chip label={permission === 'granted' ? 'Permitidas' : 'Desligadas'} tone={permission === 'granted' ? 'success' : 'default'} />}
    >
      <Text tone="muted">Usadas para avisar quando o Claude propõe algo que precisa da sua confirmação.</Text>
      {msg ? <Text tone={msg.tone}>{msg.text}</Text> : null}
      {permission === 'denied' ? (
        <Button variant="secondary" label="Abrir configurações do Android" onPress={() => void Linking.openSettings()} />
      ) : (
        <Button label={registered ? 'Aparelho ativado' : 'Ativar notificações'} icon={Bell} onPress={enable} loading={busy === 'enable'} disabled={registered} />
      )}
      {permission === 'granted' ? (
        <Button variant="secondary" label="Enviar notificação de teste" icon={Send} onPress={test} loading={busy === 'test'} />
      ) : null}
    </Card>
  );
}
