// Load environment variables from .env file
require('dotenv').config({ path: '.env' });

// Set test timeout to 30 seconds
jest.setTimeout(30000);

// Global test setup
beforeAll(() => {
  console.log('Running tests with the following configuration:');
  console.log(`- Mi Cloud Email: ${process.env.MIHOME_EMAIL ? '***' : 'Not set'}`);
  console.log(`- Device IP: ${process.env.DEVICE_IP || 'Not set'}`);
  console.log(`- Device Token: ${process.env.DEVICE_TOKEN ? '***' : 'Not set'}\n`);
});

afterAll(() => {
  // Cleanup code if needed
});
