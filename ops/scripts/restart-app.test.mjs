import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = join(dirname(fileURLToPath(import.meta.url)), 'restart-app.sh');
const temp = mkdtempSync(join(tmpdir(), 'restart-app-test-'));
const token = 'synthetic-restart-secret';
const tokenFile = join(temp, 'token');
const capture = join(temp, 'request.json');

try {
  writeFileSync(tokenFile, `${token}\n`, { mode: 0o600 });
  writeFileSync(join(temp, 'curl'), `#!/usr/bin/env node
const fs = require('node:fs');
fs.writeFileSync(process.env.RESTART_CAPTURE, JSON.stringify({ args: process.argv.slice(2), input: fs.readFileSync(0, 'utf8') }));
console.log('{}');
`, { mode: 0o700 });

  function run(args, host = 'https://restart.example.test') {
    rmSync(capture, { force: true });
    return spawnSync('bash', [script, ...args], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${temp}:${process.env.PATH}`, RESTART_TOKEN_FILE: tokenFile, RESTART_HOST: host, RESTART_CAPTURE: capture },
      input: '',
    });
  }

  for (const args of [['--dryrun'], ['--dry-run', '--unexpected']]) {
    const result = run(args);
    assert.notEqual(result.status, 0, `unsupported arguments accepted: ${args}`);
    assert.equal(existsSync(capture), false, 'invalid arguments must not send a restart request');
  }

  const insecure = run(['--dry-run'], 'http://restart.example.test');
  assert.notEqual(insecure.status, 0, 'HTTP host must be rejected');
  assert.equal(existsSync(capture), false, 'HTTP host must not receive the token');

  for (const dry of [true, false]) {
    const result = run(dry ? ['--dry-run'] : []);
    assert.equal(result.status, 0, result.stderr);
    const request = JSON.parse(readFileSync(capture, 'utf8'));
    assert.equal(request.args.some((arg) => arg.includes(token)), false, 'token leaked in curl argv');
    assert.match(request.input, /X-Restart-Token: synthetic-restart-secret/);
    assert.ok(request.args.includes(dry ? 'https://restart.example.test/ops-restart-app.php?dry_run=1' : 'https://restart.example.test/ops-restart-app.php'));
    assert.ok(request.args.includes('@-'), 'header must come from stdin');
    assert.ok(request.args.includes('=https'), 'curl must constrain the transport to HTTPS');
  }
  console.log('restart helper safety: invalid arguments and HTTP rejected; dry-run and restart use stdin credentials');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
