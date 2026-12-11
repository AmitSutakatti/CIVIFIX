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

test('generates a complaint description through Groq', async (t) => {
  const previousApiKey = process.env.GROQ_API_KEY;
  const previousModel = process.env.GROQ_DESCRIPTION_MODEL;
  const previousFetch = globalThis.fetch;
  const generatedDescription = 'Observed issue details. '.repeat(40).trim();
  let request;

  process.env.GROQ_API_KEY = 'test-groq-key';
  delete process.env.GROQ_DESCRIPTION_MODEL;
  globalThis.fetch = async (url, options) => {
    request = { url: String(url), options, body: JSON.parse(options.body) };
    return new Response(
      JSON.stringify({
        id: 'test-completion',
        object: 'chat.completion',
        created: 0,
        model: 'openai/gpt-oss-20b',
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: generatedDescription,
            },
            finish_reason: 'stop',
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };
  t.after(() => {
    restoreEnvironment('GROQ_API_KEY', previousApiKey);
    restoreEnvironment('GROQ_DESCRIPTION_MODEL', previousModel);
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
  assert.equal(response.body.data.description, generatedDescription);
  assert.ok(generatedDescription.length > 800);
  assert.equal(request.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(new Headers(request.options.headers).get('authorization'), 'Bearer test-groq-key');
  assert.equal(request.body.model, 'openai/gpt-oss-20b');
  assert.match(JSON.stringify(request.body), /Near the bus stop/);
  assert.match(request.body.messages[0].content, /4-6 sentences/);
  assert.equal(request.body.max_completion_tokens, 1000);
  assert.equal(request.body.reasoning_effort, 'low');
  assert.equal(request.body.include_reasoning, false);
});

test('rejects Groq descriptions over the complaint field limit', async (t) => {
  const previousApiKey = process.env.GROQ_API_KEY;
  const previousFetch = globalThis.fetch;
  const previousConsoleWarn = console.warn;

  process.env.GROQ_API_KEY = 'test-groq-key';
  console.warn = () => {};
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        id: 'test-completion',
        object: 'chat.completion',
        created: 0,
        model: 'openai/gpt-oss-20b',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: 'x'.repeat(1501) },
            finish_reason: 'stop',
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  t.after(() => {
    restoreEnvironment('GROQ_API_KEY', previousApiKey);
    globalThis.fetch = previousFetch;
    console.warn = previousConsoleWarn;
  });

  const response = createResponse();
  await generateComplaintDescription(
    { body: { category: 'road', title: 'Pothole' } },
    response
  );

  assert.equal(response.statusCode, 502);
  assert.match(response.body.message, /too long/);
});

test('reports an empty Groq response separately', async (t) => {
  const previousApiKey = process.env.GROQ_API_KEY;
  const previousFetch = globalThis.fetch;
  const previousConsoleWarn = console.warn;

  process.env.GROQ_API_KEY = 'test-groq-key';
  console.warn = () => {};
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        id: 'test-completion',
        object: 'chat.completion',
        created: 0,
        model: 'openai/gpt-oss-20b',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: null },
            finish_reason: 'length',
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  t.after(() => {
    restoreEnvironment('GROQ_API_KEY', previousApiKey);
    globalThis.fetch = previousFetch;
    console.warn = previousConsoleWarn;
  });

  const response = createResponse();
  await generateComplaintDescription(
    { body: { category: 'road', title: 'Pothole' } },
    response
  );

  assert.equal(response.statusCode, 502);
  assert.match(response.body.message, /returned no description text/);
});

test('returns a clear response when Groq quota is exhausted', async (t) => {
  const previousApiKey = process.env.GROQ_API_KEY;
  const previousFetch = globalThis.fetch;
  const previousConsoleError = console.error;

  process.env.GROQ_API_KEY = 'test-groq-key';
  console.error = () => {};
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        error: {
          message: 'Rate limit exceeded',
          type: 'rate_limit_error',
          code: 'rate_limit_exceeded',
        },
      }),
      { status: 429, headers: { 'Content-Type': 'application/json' } }
    );
  t.after(() => {
    restoreEnvironment('GROQ_API_KEY', previousApiKey);
    globalThis.fetch = previousFetch;
    console.error = previousConsoleError;
  });

  const response = createResponse();
  await generateComplaintDescription(
    { body: { category: 'road', title: 'Pothole' } },
    response
  );

  assert.equal(response.statusCode, 429);
  assert.match(response.body.message, /Groq free-plan quota or rate limit/);
});

test('requires a Groq API key', async (t) => {
  const previousApiKey = process.env.GROQ_API_KEY;
  const previousFetch = globalThis.fetch;

  process.env.GROQ_API_KEY = '';
  globalThis.fetch = async () => {
    throw new Error('Groq should not be called without a key');
  };
  t.after(() => {
    restoreEnvironment('GROQ_API_KEY', previousApiKey);
    globalThis.fetch = previousFetch;
  });

  const response = createResponse();
  await generateComplaintDescription(
    { body: { category: 'road', title: 'Pothole' } },
    response
  );

  assert.equal(response.statusCode, 503);
  assert.match(response.body.message, /Groq description drafting is not configured/);
});
