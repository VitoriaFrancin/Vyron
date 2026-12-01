import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext, ExpoConfig } from 'expo/config';

// google-services.json (Firebase) não vai para o repositório: o CI o cria a partir do segredo
// GOOGLE_SERVICES_JSON. Sem ele o app compila normalmente, só sem notificações do servidor.
const googleServices = join(__dirname, 'google-services.json');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    ...(existsSync(googleServices) ? { googleServicesFile: './google-services.json' } : {}),
  },
});
