// Prints strong random secrets for .env (production). Never commit the output.
import { randomBytes } from 'node:crypto';

const b64 = (n) => randomBytes(n).toString('base64');
console.log(`JWT_ACCESS_SECRET=${b64(48)}`);
console.log(`REFRESH_TOKEN_PEPPER=${b64(48)}`);
console.log(`FIELD_ENCRYPTION_KEY=${b64(32)}`);
console.log(`TELEGRAM_WEBHOOK_SECRET=${randomBytes(32).toString('hex')}`);
console.log(`CRON_SECRET=${randomBytes(32).toString('hex')}`);
console.log(`INGEST_WEBHOOK_SECRET=${randomBytes(32).toString('hex')}`);
