import { loadEnv } from '../src/config/env';

const valid = {
  MONGO_URI: 'mongodb://localhost:27018/construction',
  CLIENT_ORIGIN: 'http://localhost:3000',
  JWT_SECRET: 'x'.repeat(32),
};

describe('loadEnv', () => {
  it('returns typed config and applies defaults', () => {
    const env = loadEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.MONGO_URI).toBe(valid.MONGO_URI);
  });

  it('converts PORT from string to number', () => {
    expect(loadEnv({ ...valid, PORT: '5001' }).PORT).toBe(5001);
  });

  it('fails fast and names the missing variable', () => {
    expect(() => loadEnv({ CLIENT_ORIGIN: valid.CLIENT_ORIGIN })).toThrow(/MONGO_URI/);
  });

  it('rejects a JWT_SECRET shorter than 32 characters', () => {
    expect(() => loadEnv({ ...valid, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
  });

  it('requires JWT_SECRET', () => {
    const { JWT_SECRET: _omit, ...withoutSecret } = valid;
    expect(() => loadEnv(withoutSecret)).toThrow(/JWT_SECRET/);
  });

  it('defaults token lifetime to 1 day', () => {
    expect(loadEnv(valid).JWT_EXPIRES_IN).toBe('1d');
  });
});
