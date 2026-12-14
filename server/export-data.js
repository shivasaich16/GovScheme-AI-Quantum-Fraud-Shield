
import { MongoClient } from 'mongodb';
import fs from 'node:fs';

const client = new MongoClient('mongodb://127.0.0.1:64061');

try {
  await client.connect();

  const db = client.db('gov_fraud_bitstore');
  const collection = db.collection('bit_applications');

  const records = await collection.find({}).toArray();

  fs.writeFileSync(
    './gov_fraud_bitstore_backup.json',
    JSON.stringify(records, null, 2)
  );

  console.log('\nExport successful!');
  console.log('Total records:', records.length);
  console.log('Backup file: gov_fraud_bitstore_backup.json');
  console.log(
    'File size:',
    (fs.statSync('./gov_fraud_bitstore_backup.json').size / 1024).toFixed(2),
    'KB'
  );

} catch (error) {
  console.error('Export failed:', error);
} finally {
  await client.close();
}
