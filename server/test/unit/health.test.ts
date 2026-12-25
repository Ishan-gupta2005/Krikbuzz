import request from 'supertest';
import { expect, test } from 'vitest';
import { createApp } from '../../src/http/app.ts';

test('health returns exactly { status: "ok" }', async () => {
  const res = await request(createApp()).get('/api/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ status: 'ok' });
});

test('an unknown API route is a JSON 404', async () => {
  const res = await request(createApp()).get('/api/nope');
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ error: 'Not found', code: 'NOT_FOUND' });
});
