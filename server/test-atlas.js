import { MongoClient } from 'mongodb';
import readline from 'node:readline/promises';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const uri = await rl.question('Paste your NEW Atlas URI: ');
rl.close();

const client = new MongoClient(uri.trim(), {
  serverSelectionTimeoutMS: 15000
});

try {
  await client.connect();
  await client.db('admin').command({ ping: 1 });

  const db = client.db('gov_fraud_bitstore');
  const count = await db.collection('bit_applications').countDocuments();

  console.log('\nATLAS CONNECTION SUCCESSFUL!');
  console.log('Existing records:', count);
} catch (error) {
  console.log('\nCONNECTION FAILED:', error.message);
} finally {
  await client.close();
}
