
import { MongoClient } from 'mongodb';
import fs from 'node:fs';
import readline from 'node:readline/promises';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const uri = await rl.question('Paste your MongoDB Atlas connection URI: ');
rl.close();

const client = new MongoClient(uri.trim());

try {
  const records = JSON.parse(
    fs.readFileSync('./gov_fraud_bitstore_backup.json', 'utf8')
  );

  await client.connect();

  const db = client.db('gov_fraud_bitstore');
  const collection = db.collection('bit_applications');

  const existing = await collection.countDocuments();

  if (existing !== 0) {
    throw new Error(`Atlas collection already contains ${existing} records. Import cancelled.`);
  }

  for (let i = 0; i < records.length; i += 50) {
    await collection.insertMany(records.slice(i, i + 50));
  }

  await collection.createIndex({ appId: 1 }, { unique: true });
  await collection.createIndex({ createdAt: -1 });

  const count = await collection.countDocuments();

  console.log('\nIMPORT SUCCESSFUL');
  console.log('Exported records:', records.length);
  console.log('Atlas records:', count);

} catch (error) {
  console.error('\nIMPORT FAILED:', error.message);
} finally {
  await client.close();
}
