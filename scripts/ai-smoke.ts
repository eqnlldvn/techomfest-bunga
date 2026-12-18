import 'dotenv/config';
import { setDefaultResultOrder } from 'node:dns';

setDefaultResultOrder('ipv4first');
import { createAiClient, resolveAiConfig } from '../server/aiClient.ts';

const config = resolveAiConfig();
if (!config) {
  console.error('No AI key configured (OPENCODE_API_KEY or GEMINI_API_KEY).');
  process.exit(1);
}

const client = createAiClient();
if (!client) {
  console.error('Failed to create AI client.');
  process.exit(1);
}

console.log(
  `Provider: ${config.provider}, style: ${config.apiStyle}, model: ${config.model}, baseUrl: ${config.baseUrl}`,
);

try {
  const reply = (
    await client.generateText({
      systemInstruction: 'Jawab singkat.',
      prompt: 'Balas dengan OK saja.',
    })
  ).trim();

  if (!reply) {
    console.error('No text returned by model.');
    process.exit(1);
  }

  console.log('Model reply:', reply);
  process.exit(0);
} catch (error) {
  console.error('Smoke test failed:', error instanceof Error ? error.message : error);
  process.exit(1);
}
