import mongoose from 'mongoose';

export function loadConfig() {
  return {
    port: process.env.PORT ?? 4000,
    mongoUri: process.env.MONGODB_URI,
    // The database inside the cluster. Overrides any name in MONGODB_URI,
    // so Code Vault never writes into another project's data.
    dbName: process.env.DB_NAME ?? 'code-vault',
  };
}

export async function connectDB(uri, dbName) {
  if (!uri) {
    console.error('❌ MongoDB connection failed: MONGODB_URI is not set in .env');
    process.exit(1);
  }

  try {
    const conn = await mongoose.connect(uri, { dbName });
    console.log(`✅ MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  } catch (err) {
    console.error(`❌ MongoDB connection failed: ${err.message}`);
    process.exit(1);
  }
}
