import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { propose, review, candidate, approveArtifact, executeApproved, diagnose, repair } from '../../ai/workflow.mjs';
import { qeRoot, workflowPath, hash } from '../../ai/store.mjs';

// Opt-in integration fixtures simulate approvals to test gates, never call a live model.
test('offline browser integration: approved exact spec, real traces, defect and reviewed locator repair', { skip: process.env.QE_RUN_BROWSER_UNIT !== 'true', timeout: 180000 }, async () => {
  for (const variant of ['normal', 'wrong-total', 'missing-locator']) {
    const proposed = await propose({ story: 'As a synthetic shopper I login and search Aurora Backpack and check cart total', mock: true, variant });
    const options = { workflow: proposed.workflow, mock: true };
    let completed = false;
    try {
      const selected = review({ ...options, select: 'S1,S2,S3' });
      approveArtifact({ ...options, kind: 'scenario', hash: selected.hash });
      const planned = await candidate(options);
      await assert.rejects(executeApproved({ ...options, candidate: planned.candidate }), /approval required/);
      approveArtifact({ ...options, kind: 'candidate', hash: planned.hash });
      const first = await executeApproved({ ...options, candidate: planned.candidate });
      assert.equal(first.passed, variant === 'normal');
      assert.equal(first.traces.length, 3);
      const originalReportHash = hash(fs.readFileSync(first.report));
      const result = await diagnose({ ...options, run: first.run });
      assert.equal(result.classification, variant === 'wrong-total' ? 'app-defect' : variant === 'missing-locator' ? 'test-script' : 'uncertain');
      if (variant === 'missing-locator') {
        const revised = await repair({ ...options, run: first.run });
        assert.equal(revised.applied, false);
        await assert.rejects(executeApproved({ ...options, candidate: revised.candidate }), /approval required/);
        approveArtifact({ ...options, kind: 'repair', hash: revised.hash });
        const second = await executeApproved({ ...options, candidate: revised.candidate });
        assert.equal(second.passed, true);
        assert.notEqual(second.output, first.output);
        assert.equal(hash(fs.readFileSync(first.report)), originalReportHash);
        assert.equal(hash(fs.readFileSync(planned.path)), planned.hash);
        await assert.rejects(executeApproved({ ...options, candidate: revised.candidate }), /exhausted/);
      }
      completed = true;
    } finally {
      if (completed) {
        fs.rmSync(workflowPath(proposed.workflow), { recursive: true });
        const generated = path.join(qeRoot, 'tests', 'generated');
        for (const name of fs.readdirSync(generated)) if (name.startsWith('reviewed-' + proposed.workflow + '-')) fs.unlinkSync(path.join(generated, name));
      } else console.error('Offline integration fixture preserved for inspection: ' + proposed.workflow);
    }
  }
});
