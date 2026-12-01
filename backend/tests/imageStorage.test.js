import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('uploads fail explicitly when ImageKit is not configured', () => {
  const script = `
    const { saveUpload } = await import('./utils/imageStorage.js');
    try {
      await saveUpload({ originalname: 'photo.jpg', buffer: Buffer.from('photo') }, 'complaints');
      process.exitCode = 1;
    } catch (error) {
      if (!error.message.includes('ImageKit must be configured')) process.exitCode = 2;
    }
  `;
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', script],
    {
      cwd: backendRoot,
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'development',
        IMAGEKIT_PUBLIC_KEY: '',
        IMAGEKIT_PRIVATE_KEY: '',
        IMAGEKIT_URL_ENDPOINT: '',
      },
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
});
