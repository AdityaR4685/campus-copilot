import { createApp } from './app.js';
import { env, getConfigStatus } from './config/env.js';

const app = createApp();

app.listen(env.port, () => {
  const status = getConfigStatus();
  console.log(`Campus Copilot API listening on port ${env.port} (${env.nodeEnv})`);
  if (!status.ready) {
    console.warn(
      `[Configuration Warning] Missing environment variables: ${status.missing.join(', ')}. ` +
        `Protected endpoints will return 503 CONFIGURATION_ERROR until backend/.env is configured.`
    );
  }
});
