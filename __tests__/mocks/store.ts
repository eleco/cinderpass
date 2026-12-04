import { vi } from 'vitest';

// Route tests cover HTTP behaviour; the store's scripts run against Redis in __tests__/integration.
export const storeMock = {
  MAX_PASSPHRASE_ATTEMPTS: 5,
  createSecret: vi.fn(),
  getSecretMetadata: vi.fn(),
  revealSecret: vi.fn(),
  destroySecret: vi.fn(),
  createRequest: vi.fn(),
  getRequest: vi.fn(),
  destroyRequest: vi.fn(),
  submitToRequest: vi.fn(),
  submitSealedAnswer: vi.fn(),
  requestForOwner: vi.fn(),
  secretStatus: vi.fn(),
};

export const ratelimitMock = {
  checkRateLimit: vi.fn(async () => true),
  getIp: vi.fn(() => '127.0.0.1'),
  rateLimitResponse: vi.fn(() => new Response(JSON.stringify({ error: 'rate limited' }), { status: 429 })),
};
