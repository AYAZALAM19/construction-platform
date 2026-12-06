import { config } from 'dotenv';
import { connectDb, disconnectDb } from './config/db';
import { loadEnv } from './config/env';
import { createServer } from './server';

config({ quiet: true });

async function main() {
  const env = loadEnv();
  await connectDb(env.MONGO_URI);

  const { httpServer, io } = createServer({ clientOrigin: env.CLIENT_ORIGIN });
  httpServer.listen(env.PORT, () => console.log(`API listening on http://localhost:${env.PORT}`));

  const shutdown = async () => {
    await io.close();
    await disconnectDb();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
