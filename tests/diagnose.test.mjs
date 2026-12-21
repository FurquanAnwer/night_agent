import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { diagnose } from '../lib/diagnose.mjs';
test('identifies a lockfile mismatch only when npm ci reports it', () => {
  assert.equal(diagnose('Run npm ci\nnpm error code EUSAGE\nnpm error Missing: foo@1 from lock file').kind, 'lockfile-mismatch');
  assert.equal(diagnose('Run npm ci\nnpm error ENOTFOUND').kind, 'unknown');
});
