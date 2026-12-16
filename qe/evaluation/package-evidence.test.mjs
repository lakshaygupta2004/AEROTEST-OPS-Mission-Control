import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { assertSafeName, scanSecrets, verifyBundle, main } from './package-evidence.mjs';

test('bundle names reject credentials, traversal, private keys and runtime profiles', () => {
  for (const name of ['.env', 'framework/.env.mysql-original', '../secret', '/root/file', 'a\\b', 'a/../b', 'profile/cookies.json', 'a/.git/config', 'key.pem', 'a/node_modules/index.js'])
    assert.throws(() => assertSafeName(name));
  for (const name of ['framework/.env.example', 'evidence/report.json', 'walkthrough/demo.webm']) assert.doesNotThrow(() => assertSafeName(name));
});

test('configured secrets and private keys never enter a package', () => {
  assert.throws(() => scanSecrets(Buffer.from('prefix SECRET_FIXTURE_ONLY suffix'), ['SECRET_FIXTURE_ONLY'], 'fixture'));
  assert.throws(() => scanSecrets(Buffer.from('-----BEGIN PRIVATE KEY-----'), [], 'fixture'));
  assert.doesNotThrow(() => scanSecrets(Buffer.from('Public synthetic DemoOnly!123'), [], 'fixture'));
});

function archive(content = 'actual evidence', digestContent = content, extra = false) {
  const bytes = strToU8(content), digestBytes = strToU8(digestContent);
  const manifest = { files: { 'report.txt': { bytes: digestBytes.length, sha256: createHash('sha256').update(digestBytes).digest('hex') } } };
  return zipSync({ 'report.txt': bytes, 'bundle-manifest.json': strToU8(JSON.stringify(manifest)), ...(extra ? { 'unmanifested.txt': strToU8('extra') } : {}) });
}

test('final package verification detects changed or unmanifested evidence', () => {
  assert.equal(Object.keys(verifyBundle(archive()).files).length, 1);
  assert.throws(() => verifyBundle(archive('tampered', 'original')));
  assert.throws(() => verifyBundle(archive('actual evidence', 'actual evidence', true)));
  assert.throws(() => verifyBundle(zipSync({ 'report.txt': strToU8('no manifest') })));
});

test('packaging needs explicit scope and does not run on module import', async () => {
  await assert.rejects(main([]), /Use --package/);
});
