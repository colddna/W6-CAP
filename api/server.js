// Load .env before any other module runs, so values read at import time
// (like CLIENT_URL in app.js) are already set.
import 'dotenv/config';
import { loadConfig, connectDB } from './config/db.js';
import app from './app.js';

const config = loadConfig();

await connectDB(config.mongoUri, config.dbName);

app.listen(config.port, () => {
  console.log(`Code Vault API running at http://localhost:${config.port}`);
});
