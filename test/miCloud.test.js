const { beforeAll, afterAll, describe, it, expect } = require('@jest/globals');
const { MiCloud } = require('../dist/lib/protocol/MiCloud');

// Mock logger
const mockLogger = {
  debug: (...args) => console.log('[DEBUG]', ...args),
  info: (...args) => console.log('[INFO]', ...args),
  error: (...args) => console.error('[ERROR]', ...args),
};

describe('MiCloud', () => {
  let cloud;
  
  beforeAll(() => {
    // Skip tests if no credentials provided
    if (!process.env.MIHOME_EMAIL || !process.env.MIHOME_PASSWORD) {
      console.warn('Skipping MiCloud tests - no credentials provided');
      return;
    }
    
    cloud = new MiCloud({
      email: process.env.MIHOME_EMAIL,
      password: process.env.MIHOME_PASSWORD,
      country: process.env.MIHOME_COUNTRY || 'us',
      logger: mockLogger,
      debug: true
    });
  });

  it('should login successfully', async () => {
    if (!cloud) return;
    
    const result = await cloud.login();
    expect(result).toBeDefined();
    expect(cloud.isLoggedIn()).toBe(true);
  });

  it('should get device list', async () => {
    if (!cloud) return;
    
    const devices = await cloud.getDevices();
    expect(Array.isArray(devices)).toBe(true);
    
    if (devices.length > 0) {
      console.log('Found devices:', devices.map(d => ({
        name: d.name,
        model: d.model,
        ip: d.localip,
        token: d.token ? '***' : 'not available'
      })));
    }
  });

  it('should handle invalid credentials', async () => {
    const invalidCloud = new MiCloud({
      email: 'invalid@example.com',
      password: 'wrongpassword',
      country: 'us',
      logger: mockLogger
    });

    await expect(invalidCloud.login()).rejects.toThrow();
  });
});
