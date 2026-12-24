import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const BANK_PATH = path.resolve('public/assets/mocap/cmu_basketball.json');

test('CMU optical mocap bank exists and contains all required basketball clips', () => {
  assert.ok(fs.existsSync(BANK_PATH), 'cmu_basketball.json should exist');
  const bank = JSON.parse(fs.readFileSync(BANK_PATH, 'utf8'));

  assert.equal(bank.version, 1);
  assert.equal(bank.bones.length, 18);
  assert.ok(bank.bones.includes('pelvis'));
  assert.ok(bank.bones.includes('hand_r'));
  assert.ok(bank.bones.includes('foot_l'));

  const requiredClips = [
    'dribbleRun',
    'crossover',
    'spin',
    'defense',
    'drive',
    'jumpshot',
    'layupDunk',
    'twoFootJump',
  ];

  for (const name of requiredClips) {
    const clip = bank.clips[name];
    assert.ok(clip, `missing clip ${name}`);
    assert.ok(clip.frames.length >= 20, `${name} should have >= 20 frames`);
    assert.ok(clip.duration > 0.5, `${name} duration should be > 0.5s`);

    for (const frame of clip.frames) {
      assert.equal(frame.length, bank.bones.length * 4);
      for (let bi = 0; bi < bank.bones.length; bi++) {
        const o = bi * 4;
        const len = Math.hypot(frame[o], frame[o + 1], frame[o + 2], frame[o + 3]);
        assert.ok(Math.abs(len - 1) < 0.01, `${name} bone ${bi} quaternion should be unit length (got ${len})`);
      }
    }
  }
});
