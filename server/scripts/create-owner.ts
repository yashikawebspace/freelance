// Creates the workspace owner. There is deliberately NO public sign-up endpoint.
// Usage: npm run create-owner -- --email you@example.com --name "Your Name"
//    or npm run create-owner you@example.com "Your Name"     (works in Windows PowerShell too)
//        (password is prompted without echo, or read from OWNER_PASSWORD for CI)
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline';
import { z } from 'zod';
import { passwordPolicy } from '@fos/shared';
import { connectDb, disconnectDb, ensureIndexes } from '../src/config/db.ts';
import '../src/models/index.ts';
import { User } from '../src/models/User.ts';
import { Settings } from '../src/models/Settings.ts';
import { Wallet } from '../src/models/Finance.ts';
import { hashPassword } from '../src/services/auth.service.ts';

// PowerShell's npm shim drops `--`, so npm eats `--email/--name` and forwards only the bare
// values. Accept both forms: flags, or positionals `<email> [name...]`.
const { values: flags, positionals } = parseArgs({
  options: { email: { type: 'string' }, name: { type: 'string' } },
  allowPositionals: true,
});
const positionalEmail = positionals.find((p) => p.includes('@'));
const values = {
  email: flags.email ?? positionalEmail ?? process.env.OWNER_EMAIL,
  name: flags.name ?? (positionals.filter((p) => p !== positionalEmail).join(' ') || process.env.OWNER_NAME),
};
if (!values.email) {
  console.error('Usage: npm run create-owner you@example.com "Your Name"');
  process.exit(1);
}

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const write = (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput.bind(rl);
    (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = (s: string) =>
      write(s.startsWith(question) ? s : '*');
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function main() {
  const email = z.email().parse(values.email?.toLowerCase());
  const name = z.string().trim().min(1).max(120).parse(values.name ?? email.split('@')[0]);
  const password = process.env.OWNER_PASSWORD ?? (await promptHidden('Password (min 12 chars, upper+lower+digit): '));
  const policy = passwordPolicy.safeParse(password);
  if (!policy.success) throw new Error(policy.error.issues.map((i) => i.message).join('; '));

  await connectDb();
  await ensureIndexes();
  if (await User.exists({ email })) throw new Error(`User ${email} already exists`);
  const user = await User.create({ email, name, passwordHash: await hashPassword(password) });
  await Settings.create({ ownerId: user._id });
  await Wallet.create({ ownerId: user._id });
  console.log(`✔ Owner created: ${email}`);
}

main()
  .catch((err) => {
    console.error(`✖ ${err instanceof z.ZodError ? err.issues.map((i) => i.message).join('; ') : err.message}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb().catch(() => undefined));
