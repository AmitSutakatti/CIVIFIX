import assert from 'node:assert/strict';
import test from 'node:test';
import { generateComplaintDescription } from '../controllers/user/complaintDescriptionController.js';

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

test('generates a complaint description through Gemini', async (t) => {
  const previousApiKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_DESCRIPTION_MODEL;
  const previousFetch = globalThis.fetch;
  let request;

  process.env.GEMINI_API_KEY = 'test-gemini-key';
  delete process.env.GEMINI_DESCRIPTION_MODEL;
  globalThis.fetch = async (url, options) => {
    request = { url: String(url), options, body: JSON.parse(options.body) };
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [{ text: 'There is a pothole near the bus stop.' }],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };
  t.after(() => {
    restoreEnvironment('GEMINI_API_KEY', previousApiKey);
    restoreEnvironment('GEMINI_DESCRIPTION_MODEL', previousModel);
    globalThis.fetch = previousFetch;
  });

  const response = createResponse();
  await generateComplaintDescription(
    {
      body: {
        category: 'road',
        title: 'Pothole',
        additionalInfo: 'Near the bus stop',
      },
    },
    response
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.data.description, 'There is a pothole near the bus stop.');
  assert.match(request.url, /models\/gemini-4-hydrogen:generateContent/);
  assert.match(JSON.stringify(request.body), /Near the bus stop/);
});

test('returns a clear response when Gemini quota is exhausted', async (t) => {
  const previousApiKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  const previousConsoleError = console.error;

  process.env.GEMINI_API_KEY = 'test-gemini-key';
  console.error = () => {};
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        error: {
          code: 429,
          status: 'RESOURCE_EXHAUSTED',
          message: 'Quota exceeded',
        },
      }),
      { status: 429, headers: { 'Content-Type': 'application/json' } }
    );
  t.after(() => {
    restoreEnvironment('GEMINI_API_KEY', previousApiKey);
    globalThis.fetch = previousFetch;
    console.error = previousConsoleError;
  });

  const response = createResponse();
  await generateComplaintDescription(
    { body: { category: 'road', title: 'Pothole' } },
    response
  );

  assert.equal(response.statusCode, 429);
  assert.match(response.body.message, /Gemini quota or rate limit/);
});

test('requires a Gemini API key', async (t) => {
  const previousApiKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;

  process.env.GEMINI_API_KEY = '';
  globalThis.fetch = async () => {
    throw new Error('Gemini should not be called without a key');
  };
  t.after(() => {
    restoreEnvironment('GEMINI_API_KEY', previousApiKey);
    globalThis.fetch = previousFetch;
  });

  const response = createResponse();
  await generateComplaintDescription(
    { body: { category: 'road', title: 'Pothole' } },
    response
  );

  assert.equal(response.statusCode, 503);
  assert.match(response.body.message, /Gemini description drafting is not configured/);
});
