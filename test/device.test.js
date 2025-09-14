const { beforeAll, beforeEach, afterEach, describe, it, expect } = require('@jest/globals');

// Mock the MiIOClient (mock the TypeScript source so ts-jest handles it)
jest.mock('../src/lib/protocol/miio', () => {
  const mockMiio = jest.fn();
  
  // Mock MiIOClient methods
  const mockClient = {
    connect: jest.fn(),
    disconnect: jest.fn(),
    getStatus: jest.fn(),
    startCleaning: jest.fn(),
    pauseCleaning: jest.fn(),
    returnToDock: jest.fn(),
    on: jest.fn(),
    removeListener: jest.fn(),
    emit: jest.fn()
  };

  mockMiio.device = jest.fn().mockResolvedValue(mockClient);
  
  return {
    MiIOClient: jest.fn().mockImplementation(() => ({
      connect: mockClient.connect,
      disconnect: mockClient.disconnect,
      getStatus: mockClient.getStatus,
      startCleaning: mockClient.startCleaning,
      pauseCleaning: mockClient.pauseCleaning,
      returnToDock: mockClient.returnToDock,
      on: mockClient.on,
      removeListener: mockClient.removeListener,
      emit: mockClient.emit
    })),
    __esModule: true,
    default: mockMiio
  };
});

// Require after mocks so that the module under test sees the mocked dependency
const { DreameVacuumDevice } = require('../src/lib/device');

// Mock logger
const mockLogger = {
  debug: jest.fn(),
  info: jest.fn(),
  error: jest.fn(),
};

describe('DreameVacuumDevice', () => {
  let device;
  let mockClient;
  
  const deviceOptions = {
    id: '12345678',
    name: 'Test Vacuum',
    model: 'dreame.vacuum.p2008',
    token: 'test-token-123',
    address: '192.168.1.100',
    mac: '11:22:33:44:55:66',
    logger: mockLogger
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    
    // Create a new instance of the device for each test
    device = new DreameVacuumDevice(deviceOptions);
    
    // Get the mock client instance
    const MiIOClient = require('../src/lib/protocol/miio').MiIOClient;
    mockClient = new MiIOClient();
  });

  afterEach(async () => {
    // Clean up after each test
    if (device) {
      await device.disconnect().catch(() => {});
    }
    jest.useRealTimers();
  });

  describe('connect', () => {
    it('should connect to the device successfully', async () => {
      // Mock successful connection
      mockClient.connect.mockResolvedValue(undefined);
      
      // Mock status update
      mockClient.getStatus.mockResolvedValue({
        state: 3, // Idle
        battery: 85,
        charging: false
      });
      
      await device.connect();
      
      expect(mockClient.connect).toHaveBeenCalled();
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('Connected to device')
      );
    });

    it('should handle connection errors', async () => {
      const error = new Error('Connection failed');
      mockClient.connect.mockRejectedValue(error);
      
      await expect(device.connect()).rejects.toThrow('Connection failed');
      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.stringContaining('Failed to connect to device'),
        error
      );
    });
  });

  describe('getStatus', () => {
    it('should return the current device status', async () => {
      // Mock connected state
      mockClient.connect.mockResolvedValue(undefined);
      mockClient.getStatus.mockResolvedValue({
        state: 5, // Cleaning
        battery: 75,
        charging: false
      });
      
      await device.connect();
      const status = await device.getStatus();
      
      expect(status).toEqual({
        state: 'cleaning',
        batteryLevel: 75,
        isCharging: false
      });
    });

    it('should throw an error if not connected', async () => {
      await expect(device.getStatus()).rejects.toThrow('Device not connected');
    });
  });

  describe('startCleaning', () => {
    it('should start the cleaning process', async () => {
      mockClient.connect.mockResolvedValue(undefined);
      await device.connect();
      
      await device.startCleaning();
      
      expect(mockClient.startCleaning).toHaveBeenCalled();
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('Started cleaning')
      );
    });
  });

  describe('pauseCleaning', () => {
    it('should pause the cleaning process', async () => {
      mockClient.connect.mockResolvedValue(undefined);
      await device.connect();
      
      await device.pauseCleaning();
      
      expect(mockClient.pauseCleaning).toHaveBeenCalled();
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('Paused cleaning')
      );
    });
  });

  describe('returnToDock', () => {
    it('should send the return to dock command', async () => {
      mockClient.connect.mockResolvedValue(undefined);
      await device.connect();
      
      await device.returnToDock();
      
      expect(mockClient.returnToDock).toHaveBeenCalled();
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('Sent return to dock command')
      );
    });
  });

  describe('disconnect', () => {
    it('should disconnect from the device', async () => {
      mockClient.connect.mockResolvedValue(undefined);
      await device.connect();
      
      await device.disconnect();
      
      expect(mockClient.disconnect).toHaveBeenCalled();
    });
  });

  describe('events', () => {
    it('should emit status events when status changes', async () => {
      const statusCallback = jest.fn();
      device.on('status', statusCallback);
      
      mockClient.connect.mockResolvedValue(undefined);
      mockClient.getStatus.mockResolvedValue({
        state: 3, // Idle
        battery: 90,
        charging: false
      });
      
      await device.connect();
      
      // Simulate a status update
      mockClient.getStatus.mockResolvedValue({
        state: 5, // Cleaning
        battery: 85,
        charging: false
      });
      
      // Trigger a manual status update to avoid relying on timers
      await device['updateStatus']();
      
      expect(statusCallback).toHaveBeenCalledWith(expect.objectContaining({
        state: 'cleaning',
        batteryLevel: 85,
        isCharging: false
      }));
    });
  });
});
