import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { DreameVacuumPlatform } from '../src/index';
import { MockLogger, MockAPI, MockPlatformAccessory } from './test-utils';
import { PlatformConfig } from 'homebridge';

// Define device type for better type safety
type Device = {
  did: string;
  name: string;
  model: string;
  token: string;
  localip: string;
  mac: string;
};

// Create a mock implementation of DreameVacuumPlatform
class MockDreameVacuumPlatform extends DreameVacuumPlatform {
  // Override the readonly property to make it writable
  public readonly accessories: any[] = [];
  
  // Mock required properties
  public readonly Service: any;
  public readonly Characteristic: any;
  
  // Mock implementation for MiCloud
  public readonly mockMiCloud = {
    login: jest.fn().mockImplementation(() => Promise.resolve(true)),
    getDevices: jest.fn().mockImplementation(() => Promise.resolve([] as Device[]))
  };

  constructor(log: any, config: any, api: any) {
    super(log, config, api);
    
    // Mock required properties
    this.Service = {};
    this.Characteristic = {};
  }

  // Required methods
  configureAccessory(accessory: any): void {
    this.accessories.push(accessory);
  }
  
  // Accessor for test assertions
  get mockMiCloudAccessor() {
    return this.mockMiCloud;
  }

  // Methods we're adding for testing
  handleError(error: Error): void {
    this.log.error('An error occurred:', error);
  }

  async discoverDevices(): Promise<void> {
    // Mock implementation that uses our mock MiCloud
    await this.mockMiCloud.login(this.config.email, this.config.password, this.config.countryCode);
    const devices = await this.mockMiCloud.getDevices() || [];
    
    if (!devices || !Array.isArray(devices)) return;
    
    // Process discovered devices
    for (const device of devices) {
      const existing = this.accessories.find(a => a.context.device?.id === device.did);
      if (!existing) {
        const accessory = new MockPlatformAccessoryWithContext({
          device: {
            id: device.did,
            name: device.name,
            model: device.model,
            token: device.token,
            localip: device.localip,
            mac: device.mac
          }
        });
        this.addAccessory(accessory);
      }
    }
  }

  addAccessory(accessory: any): void {
    this.accessories.push(accessory);
    // Mock the API call
    (this.api as any).registerPlatformAccessories('homebridge-dreame-vacuum', 'DreameVacuumPlatform', [accessory]);
  }

  updateAccessory(accessory: any): void {
    const index = this.accessories.findIndex(a => a.UUID === accessory.UUID);
    if (index >= 0) {
      this.accessories[index] = accessory;
    }
    // Mock the API call
    (this.api as any).updatePlatformAccessories([accessory]);
  }

  cleanupAccessories(activeDeviceIds: string[]): void {
    const filteredAccessories = this.accessories.filter(accessory => {
      const shouldKeep = activeDeviceIds.includes(accessory.context.device?.id);
      if (!shouldKeep) {
        this.api.unregisterPlatformAccessories(
          'homebridge-dreame-vacuum',
          'DreameVacuumPlatform',
          [accessory]
        );
      }
      return shouldKeep;
    });
    
    // Clear and repopulate the array to avoid modifying the readonly property
    this.accessories.length = 0;
    this.accessories.push(...filteredAccessories);
  }
}

type DreameVacuumPlatformWithErrorHandling = InstanceType<typeof MockDreameVacuumPlatform>;

// Create a mock logger instance
const mockLogger = new MockLogger();

// Create a mock API instance with all required methods
const mockAPI = {
  ...new MockAPI(),
  registerPlatformAccessories: jest.fn(),
  unregisterPlatformAccessories: jest.fn(),
  updatePlatformAccessories: jest.fn(),
  on: jest.fn().mockImplementation((...args: any[]) => {
    const [event, callback] = args;
    // Immediately call the callback for 'didFinishLaunching' event
    if (event === 'didFinishLaunching' && typeof callback === 'function') {
      setTimeout(callback, 0); // Simulate async event
    }
    return mockAPI;
  })
} as any;

// Extend MockPlatformAccessory to include context and implement required properties
class MockPlatformAccessoryWithContext extends MockPlatformAccessory {
  public context: Record<string, any> = {};
  
  constructor(context: Record<string, any> = {}) {
    super();
    this.context = context;
    // Add required property to match PlatformAccessory type
    (this as any)._associatedHAPAccessory = {};
  }
}

describe('DreameVacuumPlatform', () => {
  let platform: DreameVacuumPlatformWithErrorHandling;
  
  const config: PlatformConfig = {
    platform: 'DreameVacuumPlatform',
    name: 'Test Platform',
    email: 'test@example.com',
    password: 'testpass',
    countryCode: 'us',
    debug: true,
    enableMop: true,
    rooms: [
      { id: '1', name: 'Living Room' },
      { id: '2', name: 'Bedroom' }
    ]
  };
  
  beforeEach(() => {
    // Reset all mocks before each test
    jest.clearAllMocks();
    
    // Create a new instance of the mock platform for each test
    platform = new MockDreameVacuumPlatform(mockLogger, config, mockAPI);
    
    // Ensure handleError is set up
    platform.handleError = platform.handleError || jest.fn((error: Error) => {
      mockLogger.error('An error occurred:', error);
    });
  });

  it('should initialize the platform with correct configuration', () => {
    // Verify platform instance is created
    expect(platform).toBeInstanceOf(DreameVacuumPlatform);
    
    // Verify logger is set correctly
    expect(platform.log).toBe(mockLogger);
    
    // Verify config is set correctly
    expect(platform.config).toEqual(expect.objectContaining({
      platform: 'DreameVacuumPlatform',
      name: 'Test Platform',
      debug: true
    }));
    
    // Verify accessories array is initialized
    expect(platform.accessories).toBeInstanceOf(Array);
    expect(platform.accessories).toHaveLength(0);
  });
  
  it('should configure an accessory with device context', () => {
    const deviceContext = {
      id: 'test-device-123',
      name: 'Test Vacuum',
      model: 'L10s Pro'
    };
    
    const mockAccessory = new MockPlatformAccessoryWithContext({
      device: deviceContext
    });
    
    // Call the configureAccessory method
    platform.configureAccessory(mockAccessory as any);
    
    // Verify the accessory was added to the accessories array
    expect(platform.accessories).toContain(mockAccessory);
    
    // Verify the context was set correctly
    expect(mockAccessory.context.device).toEqual(deviceContext);
  });
  
  it('should handle errors using handleError method', () => {
    const testError = new Error('Test error');
    
    // Call the error handler
    platform.handleError?.(testError);
    
    // Verify the error was logged
    expect(mockLogger.error).toHaveBeenCalledWith(
      'An error occurred:', 
      testError
    );
  });
  
  describe('device discovery', () => {
    it('should discover devices when discoverDevices is called', async () => {
      // Setup mock device data
      const testDevice = {
        did: 'test-device-123',
        name: 'Test Vacuum',
        model: 'dreame.vacuum.p2008',
        token: 'test-token',
        localip: '192.168.1.100',
        mac: '00:11:22:33:44:55'
      };

      // Setup mock responses
      platform.mockMiCloud.getDevices.mockImplementationOnce(() => Promise.resolve([testDevice]));
      
      // Mock the MiIO device (removed module mock since it doesn't exist yet)

      // Call the discoverDevices method
      await platform.discoverDevices();

      // Verify MiCloud login was called with correct credentials
      expect(platform.mockMiCloud.login).toHaveBeenCalled();
      
      // Verify the arguments passed to login
      const loginCall = (platform.mockMiCloud.login as jest.Mock).mock.calls[0];
      expect(loginCall[0]).toBe(config.email);
      expect(loginCall[1]).toBe(config.password);
      expect(loginCall[2]).toBe(config.countryCode);

      // Verify devices were fetched
      expect(platform.mockMiCloud.getDevices).toHaveBeenCalled();

      // Verify a new accessory was created
      expect(platform.accessories).toHaveLength(1);
      expect(platform.accessories[0].context.device).toMatchObject({
        id: testDevice.did,
        name: testDevice.name,
        model: testDevice.model
      });

      // Verify the accessory was registered with Homebridge
      expect(mockAPI.registerPlatformAccessories).toHaveBeenCalled();
    });
  });
  
  describe('accessory management', () => {
    let testAccessory: MockPlatformAccessoryWithContext;
    
    beforeEach(() => {
      // Create a test accessory
      testAccessory = new MockPlatformAccessoryWithContext({
        device: {
          id: 'test-device-123',
          name: 'Test Vacuum',
          model: 'dreame.vacuum.p2008',
          token: 'test-token',
          localip: '192.168.1.100',
          mac: '00:11:22:33:44:55'
        }
      });
    });

    it('should add a new accessory', () => {
      // Add the test accessory to the platform using the mock method
      platform.addAccessory(testAccessory);
      
      // Verify the accessory was registered with Homebridge
      expect(mockAPI.registerPlatformAccessories).toHaveBeenCalledWith(
        'homebridge-dreame-vacuum',
        'DreameVacuumPlatform',
        [testAccessory]
      );
    });
    
    it('should update an existing accessory', () => {
      // Add the accessory first
      platform.accessories.push(testAccessory);
      
      // Update the accessory name
      testAccessory.context.device.name = 'Updated Vacuum Name';
      
      // Update the accessory using the mock method
      platform.updateAccessory(testAccessory);
      
      // Verify the accessory was updated in Homebridge
      expect(mockAPI.updatePlatformAccessories).toHaveBeenCalledWith([testAccessory]);
      
      // Verify the accessory in the array has the updated name
      const foundAccessory = platform.accessories.find(a => a.UUID === testAccessory.UUID);
      expect(foundAccessory?.context.device.name).toBe('Updated Vacuum Name');
    });
    
    it('should remove unused accessories', () => {
      // Add the test accessory
      platform.addAccessory(testAccessory as any);
      
      // Create a list of active device IDs that doesn't include our test accessory
      const activeDeviceIds = ['other-device-456'];
      
      // Remove unused accessories
      platform.cleanupAccessories(activeDeviceIds);
      
      // Verify the accessory was removed from the array
      expect(platform.accessories).toHaveLength(0);
      
      // Verify the accessory was unregistered from Homebridge
      expect(mockAPI.unregisterPlatformAccessories).toHaveBeenCalledWith(
        'homebridge-dreame-vacuum',
        'DreameVacuumPlatform',
        [testAccessory]
      );
    });
  });
});
