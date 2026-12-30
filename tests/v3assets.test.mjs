import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const V3_DIR = path.resolve('public/assets/v3');
const LEGENDS = ['stretch', 'silk', 'brickhouse', 'bonafide', 'treysmooth', 'djtitan'];

test('v3.0 motion-matching binary database and metadata are intact', () => {
  const metaPath = path.join(V3_DIR, 'motion_v3_meta.json');
  const binPath = path.join(V3_DIR, 'motion_v3.bin');
  assert.ok(fs.existsSync(metaPath), 'motion_v3_meta.json should exist');
  assert.ok(fs.existsSync(binPath), 'motion_v3.bin should exist');

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const binSize = fs.statSync(binPath).size;

  assert.equal(meta.hz, 30);
  assert.ok(meta.clips.length >= 70, `expected >= 70 CMU clips, got ${meta.clips.length}`);
  const totalFrames = meta.clips.reduce((acc, c) => acc + c.n, 0);
  assert.ok(totalFrames >= 6000, `expected >= 6000 frames, got ${totalFrames}`);

  const stride = meta.width || 65;
  const expectedBytes = totalFrames * stride * 2;
  assert.equal(binSize, expectedBytes, `motion_v3.bin size mismatch: ${binSize} vs ${expectedBytes}`);

  const tagSet = new Set();
  const names = new Set();
  for (const c of meta.clips) {
    names.add(c.name);
    for (const ch of c.tags || '') tagSet.add(ch);
  }
  for (const reqTag of ['d', 'b', 'g', 'r', 'w', 'i']) {
    assert.ok(tagSet.has(reqTag), `missing motion tag '${reqTag}'`);
  }
  for (const reqClip of ['spin', 'spinL', 'jumper', 'layup', 'twoFoot', 'soar', 'tuck', 'leap', 'stagger']) {
    assert.ok(names.has(reqClip), `missing discrete clip '${reqClip}'`);
  }
});

test('all 6 custom Rocketbox 3D legends, 6 crowd fans, textures, and MIT license exist', () => {
  assert.ok(fs.existsSync(path.join(V3_DIR, 'ROCKETBOX_LICENSE.txt')), 'ROCKETBOX_LICENSE.txt should exist');

  const checkAvatar = (label, data) => {
    assert.ok(data.rig && data.rig.tall > 0.8, `${label} missing rig`);
    assert.ok(data.groups && data.groups.body && data.groups.head, `${label} missing body/head mesh groups`);
    for (const [kind, grp] of Object.entries(data.groups)) {
      assert.ok(grp.n > 100, `${label}.${kind} too few vertices`);
      if (grp.mat?.map) {
        const texPath = path.join(V3_DIR, 'textures', grp.mat.map);
        assert.ok(fs.existsSync(texPath), `${label}.${kind} missing diffuse texture ${grp.mat.map}`);
      }
      if (grp.mat?.nmap) {
        const nmapPath = path.join(V3_DIR, 'textures', grp.mat.nmap);
        assert.ok(fs.existsSync(nmapPath), `${label}.${kind} missing normal texture ${grp.mat.nmap}`);
      }
    }
  };

  for (const id of LEGENDS) {
    const p = path.join(V3_DIR, 'avatars', `${id}.json`);
    assert.ok(fs.existsSync(p), `missing legend avatar ${id}.json`);
    checkAvatar(id, JSON.parse(fs.readFileSync(p, 'utf8')));
  }

  const crowdPath = path.join(V3_DIR, 'avatars', 'crowd.json');
  assert.ok(fs.existsSync(crowdPath), 'missing crowd.json');
  const crowd = JSON.parse(fs.readFileSync(crowdPath, 'utf8'));
  assert.ok(Array.isArray(crowd) && crowd.length >= 6, 'crowd.json should contain >= 6 3D fans');
  crowd.forEach((fan, idx) => checkAvatar(`fan_${idx}`, fan));
});
