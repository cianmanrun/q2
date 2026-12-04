// Fixed seeds are public test fixtures. Never use these identities for funds.
import { ml_dsa65 } from '../../app/vendor/pq/ml-dsa65.js';
import { createHash } from 'node:crypto';
const [role, message] = process.argv.slice(2);
const seed = createHash('sha256').update('public q2 test fixture '+role).digest();
const { publicKey, secretKey } = ml_dsa65.keygen(seed);
const hex = x => Buffer.from(x).toString('hex');
console.log(JSON.stringify({publicKey:hex(publicKey), signature:message && hex(ml_dsa65.sign(Buffer.from(message,'hex'),secretKey))}));
