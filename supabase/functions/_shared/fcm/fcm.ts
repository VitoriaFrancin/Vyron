// Envio de notificações pelo Firebase Cloud Messaging (API HTTP v1), direto do servidor.
// Credencial: segredo FCM_SERVICE_ACCOUNT (JSON da conta de serviço do Firebase) nas Edge Functions.
import { importPKCS8, SignJWT } from 'jose';

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

let cached: { token: string; expiresAt: number } | null = null;

function serviceAccount(): ServiceAccount {
  const raw = Deno.env.get('FCM_SERVICE_ACCOUNT');
  if (!raw) throw new Error('FCM_SERVICE_ACCOUNT não configurado');
  const sa = JSON.parse(raw) as ServiceAccount;
  if (!sa.project_id || !sa.client_email || !sa.private_key) throw new Error('FCM_SERVICE_ACCOUNT inválido');
  return sa;
}

async function accessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.expiresAt - 60 > now) return cached.token;
  const key = await importPKCS8(sa.private_key, 'RS256');
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/firebase.messaging' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!res.ok) throw new Error(`Falha ao obter token do Google: ${res.status}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: body.access_token, expiresAt: now + body.expires_in };
  return body.access_token;
}

export type PushMessage = {
  title: string;
  body: string;
  channelId: string;
  data?: Record<string, string>;
};

export type SendResult = { token: string; ok: boolean; unregistered: boolean; status: number };

/** Envia para cada token; marca `unregistered` quando o FCM diz que o aparelho não existe mais. */
export async function sendPush(tokens: string[], msg: PushMessage): Promise<SendResult[]> {
  const sa = serviceAccount();
  const bearer = await accessToken(sa);
  const url = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
  return Promise.all(
    tokens.map(async (token) => {
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: msg.title, body: msg.body },
            data: msg.data ?? {},
            android: { priority: 'HIGH', notification: { channel_id: msg.channelId, color: '#2BC4D8' } },
          },
        }),
      });
      const text = res.ok ? '' : await res.text();
      return { token, ok: res.ok, status: res.status, unregistered: res.status === 404 || text.includes('UNREGISTERED') };
    }),
  );
}

/**
 * Mensagem só de dados: o próprio app (expo-notifications) monta a notificação. Necessário para botões de ação
 * (categoryId) funcionarem com o app fechado. Campos lidos pelo Android: title, message, body (JSON), categoryId,
 * channelId, tag (mesmo tag substitui a notificação anterior), color.
 */
export async function sendDataPush(
  tokens: string[],
  msg: { title: string; message: string; channelId: string; categoryId?: string; tag?: string; data?: Record<string, string> },
): Promise<SendResult[]> {
  const sa = serviceAccount();
  const bearer = await accessToken(sa);
  const url = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
  const data: Record<string, string> = {
    title: msg.title,
    message: msg.message,
    channelId: msg.channelId,
    color: '#2BC4D8',
    body: JSON.stringify(msg.data ?? {}),
    ...(msg.categoryId ? { categoryId: msg.categoryId } : {}),
    ...(msg.tag ? { tag: msg.tag } : {}),
  };
  return Promise.all(
    tokens.map(async (token) => {
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { token, data, android: { priority: 'HIGH' } } }),
      });
      const text = res.ok ? '' : await res.text();
      return { token, ok: res.ok, status: res.status, unregistered: res.status === 404 || text.includes('UNREGISTERED') };
    }),
  );
}
