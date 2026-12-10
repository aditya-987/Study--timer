// Verify that every favicon is the exact corresponding frame of the source ICO.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const ico = fs.readFileSync(path.join(root, 'study-timer.ico'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const expected = [16, 24, 32, 48, 64, 128, 256];
const found = [];
for (let i = 0; i < ico.readUInt16LE(4); i++) {
  const entry = 6 + 16 * i;
  const size = ico[entry] || 256;
  const offset = ico.readUInt32LE(entry + 12);
  const length = ico.readUInt32LE(entry + 8);
  const file = `assets/icons/study-timer-${size}.png`;
  const png = fs.readFileSync(path.join(root, file));
  assert.deepEqual(png, ico.subarray(offset, offset + length));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), size);
  assert.equal(png.readUInt32BE(20), size);
  assert.ok(html.includes(`href="${file}" type="image/png" sizes="${size}x${size}"`));
  found.push(size);
}
assert.deepEqual(found.sort((a, b) => a - b), expected);
assert.ok(html.includes('href="study-timer.ico"'));
assert.ok(html.includes('href="assets/icons/study-timer.svg"'));
assert.ok(!html.includes('href="assets/timer.svg"'));
console.log('PASS: all seven PNG frames are byte-identical to the ICO, have correct dimensions, and are linked in index.html.');
