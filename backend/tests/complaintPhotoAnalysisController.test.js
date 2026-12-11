import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeComplaintPhotos } from '../controllers/user/complaintPhotoAnalysisController.js';

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function restoreEnvironment(name, value) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

function createRequest(files) {
  return {
    body: {
      category: 'road',
      title: 'Pothole by the bus stop',
      description: 'A pothole is visible near the bus stop.',
      additionalInfo: '',
    },
    files,
  };
}

test('analyzes selected photos in Groq batches of at most three', async (t) => {
  const previousApiKey = process.env.GROQ_API_KEY;
  const previousModel = process.env.GROQ_VISION_MODEL;
  const previousFetch = globalThis.fetch;
  const requestBodies = [];

  process.env.GROQ_API_KEY = 'test-groq-key';
  delete process.env.GROQ_VISION_MODEL;
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    requestBodies.push({ url: String(url), body });
    const images = body.messages[1].content.filter((item) => item.type === 'image_url');
    return new Response(
      JSON.stringify({
        id: 'test-completion',
        object: 'chat.completion',
        created: 0,
        model: 'qwen/qwen3.8-27b',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              photos: images.map((_, index) => ({
                index,
                accepted: true,
                reason: '',
                observations: `Visible detail ${index + 1}`,
              })),
            }),
          },
          finish_reason: 'stop',
        }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };
  t.after(() => {
    restoreEnvironment('GROQ_API_KEY', previousApiKey);
    restoreEnvironment('GROQ_VISION_MODEL', previousModel);
    globalThis.fetch = previousFetch;
  });

  const files = Array.from({ length: 4 }, (_, index) => ({
    buffer: Buffer.from(`image-${index}`),
    mimetype: 'image/jpeg',
  }));
  const response = createResponse();
  await analyzeComplaintPhotos(createRequest(files), response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.data.photos.length, 4);
  assert.deepEqual(
    response.body.data.photos.map((photo) => photo.index),
    [0, 1, 2, 3]
  );
  assert.equal(response.body.data.photos[3].observations, 'Visible detail 1');
  assert.equal(requestBodies.length, 2);
  assert.deepEqual(
    requestBodies.map(({ body }) =>
      body.messages[1].content.filter((item) => item.type === 'image_url').length
    ).sort(),
    [1, 3]
  );
  assert.ok(requestBodies.every(({ url }) => url === 'https://api.groq.com/openai/v1/chat/completions'));
  assert.ok(requestBodies.every(({ body }) => body.model === 'qwen/qwen3.8-27b'));
  assert.ok(requestBodies.some(({ body }) =>
    body.messages[1].content.some((item) =>
      item.image_url?.url === `data:image/jpeg;base64,${Buffer.from('image-0').toString('base64')}`
    )
  ));
});

test('rejects unsupported complaint categories before calling Groq', async (t) => {
  const previousApiKey = process.env.GROQ_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.GROQ_API_KEY = 'test-groq-key';
  globalThis.fetch = async () => {
    throw new Error('Groq should not be called for invalid input');
  };
  t.after(() => {
    restoreEnvironment('GROQ_API_KEY', previousApiKey);
    globalThis.fetch = previousFetch;
  });

  const response = createResponse();
  await analyzeComplaintPhotos({
    ...createRequest([{ buffer: Buffer.from('image'), mimetype: 'image/jpeg' }]),
    body: { category: 'unknown' },
  }, response);

  assert.equal(response.statusCode, 400);
  assert.match(response.body.message, /supported complaint category/);
});
