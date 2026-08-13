import assert from 'node:assert/strict';
import test from 'node:test';

import {
  answerAboutImageSchema,
  compareImagesSchema,
  describeImageSchema,
  ocrImageSchema,
  opencodePastedImageSchema,
  toolInputSchemas,
  uploadImageSchema,
  uploadImageToolInputSchema,
  opencodePastedImageToolInputSchema
} from '../src/schemas.js';
import type { z } from 'zod';

const caller = { _caller_model: 'glm-4.5' };

test('describe_image accepts path input and defaults', () => {
  const parsed = describeImageSchema.parse({
    image: { path: 'sample.png' },
    ...caller
  });

  assert.equal(parsed.image.path, 'sample.png');
  assert.equal(parsed.detail, 'medium');
  assert.equal(parsed.maxTokens, 2048);
});

test('image input requires exactly one source selector', () => {
  assert.throws(() => describeImageSchema.parse({
    image: {},
    ...caller
  }), /exactly one/);
  assert.throws(() => describeImageSchema.parse({
    image: { path: 'sample.png', url: 'https://example.com/sample.png' },
    ...caller
  }), /exactly one/);
});

test('base64 input requires mediaType', () => {
  assert.throws(() => describeImageSchema.parse({
    image: { base64: Buffer.from('x').toString('base64') },
    ...caller
  }), /mediaType is required/);

  const parsed = describeImageSchema.parse({
    image: {
      base64: Buffer.from('x').toString('base64'),
      mediaType: 'image/png'
    },
    ...caller
  });

  assert.equal(parsed.image.mediaType, 'image/png');
});

test('ocr_image accepts language and layout options', () => {
  const parsed = ocrImageSchema.parse({
    image: { url: 'https://example.com/sample.png' },
    language: 'Chinese',
    preserveLayout: false,
    ...caller
  });

  assert.equal(parsed.language, 'Chinese');
  assert.equal(parsed.preserveLayout, false);
  assert.equal(parsed.maxTokens, 2048);
});

test('answer_about_image requires a question', () => {
  assert.throws(() => answerAboutImageSchema.parse({
    image: { path: 'sample.png' },
    ...caller
  }));

  const parsed = answerAboutImageSchema.parse({
    image: { path: 'sample.png' },
    question: 'What is visible?',
    ...caller
  });

  assert.equal(parsed.question, 'What is visible?');
});

test('compare_images requires two images and accepts instruction', () => {
  const parsed = compareImagesSchema.parse({
    firstImage: { path: 'before.png' },
    secondImage: { path: 'after.png' },
    instruction: 'Focus on UI layout changes.',
    ...caller
  });

  assert.equal(parsed.firstImage.path, 'before.png');
  assert.equal(parsed.secondImage.path, 'after.png');
  assert.equal(parsed.maxTokens, 1536);
});

test('schemas reject unsupported mime types and invalid options', () => {
  assert.throws(() => describeImageSchema.parse({
    image: { base64: 'eA==', mediaType: 'image/bmp' },
    ...caller
  }));

  assert.throws(() => describeImageSchema.parse({
    image: { path: 'sample.png' },
    detail: 'extreme',
    ...caller
  }));

  assert.throws(() => describeImageSchema.parse({
    image: { path: 'sample.png' },
    maxTokens: 16,
    ...caller
  }));
});

test('schemas accept an optional _caller_model and default reasoningEffort', () => {
  const without = describeImageSchema.parse({ image: { path: 'sample.png' } });
  assert.equal(without._caller_model, undefined);

  const withCaller = describeImageSchema.parse({
    image: { path: 'sample.png' },
    _caller_model: 'glm-4.5'
  });
  assert.equal(withCaller._caller_model, 'glm-4.5');
  assert.equal(withCaller.reasoningEffort, 'medium');
});

test('tool input schemas expose expected MCP tools', () => {
  assert.deepEqual(Object.keys(toolInputSchemas), [
    'describe_image',
    'ocr_image',
    'answer_about_image',
    'compare_images'
  ]);

  assert.equal(toolInputSchemas.describe_image.required.includes('image'), true);
  assert.equal(toolInputSchemas.describe_image.required.includes('_caller_model'), false);
  assert.equal(toolInputSchemas.ocr_image.required.includes('_caller_model'), false);
  assert.equal(toolInputSchemas.answer_about_image.required.includes('question'), true);
  assert.equal(toolInputSchemas.answer_about_image.required.includes('_caller_model'), false);
  assert.equal(toolInputSchemas.compare_images.required.includes('_caller_model'), false);
  assert.equal(toolInputSchemas.answer_about_image.properties.reasoningEffort.default, 'medium');
});

test('tool input JSON schemas match zod schemas field-for-field (no drift)', () => {
  // Regression guard: tools/list advertises the hand-written JSON schemas, but
  // call arguments are validated against the zod schemas (.strict()). If the two
  // ever disagree, clients following tools/list get InvalidParams. Every zod
  // tool schema must therefore expose exactly the same field set as its JSON
  // counterpart.
  const pairs: Array<{ name: string; zodSchema: z.ZodObject<z.ZodRawShape>; jsonSchema: { properties: Record<string, unknown> } }> = [
    { name: 'describe_image', zodSchema: describeImageSchema, jsonSchema: toolInputSchemas.describe_image },
    { name: 'ocr_image', zodSchema: ocrImageSchema, jsonSchema: toolInputSchemas.ocr_image },
    { name: 'answer_about_image', zodSchema: answerAboutImageSchema, jsonSchema: toolInputSchemas.answer_about_image },
    { name: 'compare_images', zodSchema: compareImagesSchema, jsonSchema: toolInputSchemas.compare_images },
    { name: 'upload_image', zodSchema: uploadImageSchema, jsonSchema: uploadImageToolInputSchema },
    { name: 'opencode_pasted_image', zodSchema: opencodePastedImageSchema, jsonSchema: opencodePastedImageToolInputSchema }
  ];

  for (const { name, zodSchema, jsonSchema } of pairs) {
    const zodKeys = Object.keys(zodSchema.shape).sort();
    const jsonKeys = Object.keys(jsonSchema.properties).sort();
    assert.deepEqual(jsonKeys, zodKeys, `${name}: JSON schema properties must match zod schema keys`);
  }
});
