const { DreameVacuumDevice } = require('../dist/lib/device');
const { MiCloud } = require('../dist/lib/protocol/MiCloud');

// Configuration - replace with your test device details
const config = {
  email: process.env.MIHOME_EMAIL || 'your-email@example.com',
  password: process.env.MIHOME_PASSWORD || 'your-password',
  country: process.env.MIHOME_COUNTRY || 'us',
  deviceId: process.env.DEVICE_ID || 'your-device-id',
  localToken: process.env.DEVICE_TOKEN || 'your-device-token',
  localAddress: process.env.DEVICE_IP || '192.168.1.x'
};

async function testCloudConnection() {
  console.log('Testing Mi Cloud connection...');
  const cloud = new MiCloud({
    email: config.email,
    password: config.password,
    country: config.country,
    debug: true
  });

  try {
    await cloud.login();
    console.log('✅ Successfully connected to Mi Cloud');
    
    // List devices
    const devices = await cloud.getDevices();
    console.log('\nFound devices:', devices.map(d => ({
      name: d.name,
      model: d.model,
      ip: d.localip,
      token: d.token
    })));
    
    return devices.find(d => d.did === config.deviceId || d.localip === config.localAddress);
  } catch (error) {
    console.error('❌ Mi Cloud connection failed:', error.message);
    return null;
  }
}

async function testLocalConnection(deviceInfo) {
  if (!deviceInfo) {
    console.log('Skipping local connection test - no device info available');
    return null;
  }

  console.log('\nTesting local device connection...');
  const device = new DreameVacuumDevice({
    name: 'Test Vacuum',
    address: deviceInfo.localip || config.localAddress,
    token: deviceInfo.token || config.localToken,
    deviceId: deviceInfo.did || config.deviceId,
    debug: true
  });

  try {
    await device.connect();
    console.log('✅ Successfully connected to device');
    return device;
  } catch (error) {
    console.error('❌ Local connection failed:', error.message);
    return null;
  }
}

async function testBasicCommands(device) {
  if (!device) {
    console.log('Skipping basic commands test - no device available');
    return;
  }

  console.log('\nTesting basic commands...');
  
  try {
    // Get status
    const status = await device.getStatus();
    console.log('Current status:', status);

    // Test start/stop
    console.log('Starting cleaning...');
    await device.startCleaning();
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    console.log('Pausing cleaning...');
    await device.pauseCleaning();
    
    console.log('Returning to dock...');
    await device.returnToBase();
    
    console.log('✅ Basic commands test completed');
  } catch (error) {
    console.error('❌ Basic commands test failed:', error.message);
  }
}

async function testRoomCleaning(device) {
  if (!device) {
    console.log('Skipping room cleaning test - no device available');
    return;
  }

  console.log('\nTesting room cleaning...');
  
  try {
    // Test cleaning a specific room (replace with actual room IDs from your setup)
    const roomId = 1; // Replace with a valid room ID
    console.log(`Cleaning room ${roomId}...`);
    await device.cleanRooms([roomId]);
    
    // Wait for 10 seconds then stop
    await new Promise(resolve => setTimeout(resolve, 10000));
    await device.pauseCleaning();
    
    console.log('✅ Room cleaning test completed');
  } catch (error) {
    console.error('❌ Room cleaning test failed:', error.message);
  }
}

async function runTests() {
  console.log('Starting Dreame Vacuum Plugin Tests\n');
  
  // Test cloud connection and get device info
  const deviceInfo = await testCloudConnection();
  
  // Test local connection
  const device = await testLocalConnection(deviceInfo);
  
  // Test basic commands
  await testBasicCommands(device);
  
  // Test room cleaning
  await testRoomCleaning(device);
  
  console.log('\nTests completed');
  
  // Exit after a short delay
  setTimeout(() => process.exit(0), 1000);
}

// Run the tests
runTests().catch(error => {
  console.error('Test failed:', error);
  process.exit(1);
});
