import type { PlatformAccessory, Service, AccessoryPluginConstructor } from 'homebridge';
import { EventEmitter } from 'events';
import { jest } from '@jest/globals';

// NOTE: Keep test mocks permissive to avoid strict type coupling with Homebridge versions.

// Helper type retained for possible future use (not required in current tests)
// type Mockable<T> = T;

// Simplified Mock Logger
// Simplified Mock Logger. We intentionally avoid strict Logger typing to keep tests stable across Homebridge versions.
export class MockLogger {
  prefix = '';
  info = jest.fn();
  warn = jest.fn();
  error = jest.fn();
  debug = jest.fn();
  log = jest.fn();
  addPrefix = jest.fn();
  removePrefix = jest.fn();
  setDebugEnabled = jest.fn();
  isDebugEnabled = jest.fn(() => false);
}

// Exports are consolidated at the bottom of the file

// Mock Platform Accessory with proper type safety
export class MockPlatformAccessory extends EventEmitter {
  // Required properties
  UUID = 'test-uuid';
  displayName = 'Test Accessory';
  context: Record<string, any> = {};
  services: any[] = [];
  category = 0;
  _associatedHAPAccessory: any = {};
  _associatedPlugin = 'test-plugin';
  _associatedPlatform = 'test-platform';
  reachable = false;
  
  // Required methods with proper types
  getService(_name: string | any): Service | undefined {
    return undefined;
  }
  
  addService(_serviceOrConstructor: any, ..._args: any[]): Service {
    return {
      setCharacteristic: jest.fn(),
      getCharacteristic: jest.fn().mockReturnThis(),
      updateCharacteristic: jest.fn()
    } as unknown as Service;
  }
  
  removeService(_service: Service): void {
    // Mock implementation
  }
  
  getServiceById(_uuid: string | any, _subType: string): Service | undefined {
    return undefined;
  }
  
  getServiceByUUIDAndSubType(_uuid: string | any, _subType: string): Service | undefined {
    return undefined;
  }
  
  updateReachability(reachable: boolean): void {
    this.reachable = reachable;
  }
  
  configureController(_controller: any): void {
    // Mock implementation
  }
  
  configureCameraSource(cameraSource: any): any {
    return cameraSource; // Return the camera source as is for testing
  }
  
  removeController(_controller: any): void {
    // Mock implementation
  }
  
  get associatedHAPAccessory() {
    return this._associatedHAPAccessory;
  }
  
  set associatedHAPAccessory(accessory: any) {
    this._associatedHAPAccessory = accessory;
  }
}

// Mock API with permissive typing for tests only
export class MockAPI extends EventEmitter {
  // Minimal mock HAP/characteristics
  hap: any = {
    Service: {
      AccessoryInformation: 'AccessoryInformation',
      Fan: 'Fan',
      BatteryService: 'BatteryService',
      Switch: 'Switch'
    },
    Characteristic: {
      Manufacturer: 'Manufacturer',
      Model: 'Model',
      SerialNumber: 'SerialNumber',
      FirmwareRevision: 'FirmwareRevision',
      On: 'On',
      RotationSpeed: 'RotationSpeed',
      BatteryLevel: 'BatteryLevel',
      ChargingState: 'ChargingState',
      StatusLowBattery: 'StatusLowBattery'
    },
    HapStatusError: class HapStatusError extends Error {},
    HAPStatus: { SUCCESS: 0 }
  };

  version = 1.3;
  serverVersion = '1.3.5';
  
  user: any = {
    storagePath: () => '/tmp',
    configPath: () => '/tmp',
    persistPath: () => '/tmp',
    cachedAccessoryPath: () => '/tmp',
    setStoragePath: () => {},
    storageAccessed: false
  };
  
  platformAccessory: any = MockPlatformAccessory as any;
  hapLegacyTypes: any = {};
  
  // Mock implementations
  registerPlatform = jest.fn();
  registerPlatformAccessories = jest.fn();
  unregisterPlatformAccessories = jest.fn();
  publishExternalAccessories = jest.fn();
  
  versionGreaterOrEqual(_version: string): boolean {
    return true;
  }
  
  registerAccessory(_arg1: string, _arg2: string | AccessoryPluginConstructor, _arg3?: AccessoryPluginConstructor): void {
    // Mock implementation
  }
  
  updatePlatformAccessories(_accessories: PlatformAccessory[]): void {
    // Mock implementation
  }
  
  publishCameraAccessories(_pluginName: string, _accessories: PlatformAccessory[]): void {
    // Mock implementation
  }
  
  // EventEmitter methods with proper types
  on(event: 'didFinishLaunching', listener: () => void): this;
  on(event: 'shutdown', listener: () => void): this;
  on(event: string | symbol, listener: (...args: any[]) => void): this {
    super.on(event, listener);
    return this;
  }
  
  once(event: string | symbol, listener: (...args: any[]) => void): this {
    super.once(event, listener);
    return this;
  }

  emit(event: string | symbol, ...args: any[]): boolean {
    return super.emit(event, ...args);
  }
  
  removeListener(_event: string | symbol, _listener: (...args: any[]) => void): this {
    return this;
  }
  
  removeAllListeners(_event?: string | symbol): this {
    return this;
  }
  
  setMaxListeners(_n: number): this {
    return this;
  }
  
  getMaxListeners(): number {
    return 10;
  }
  
  listeners(_event: string | symbol): Function[] {
    return [];
  }
  
  rawListeners(_event: string | symbol): Function[] {
    return [];
  }
  
  listenerCount(_event: string | symbol): number {
    return 0;
  }
  
  prependListener(_event: string | symbol, _listener: (...args: any[]) => void): this {
    return this;
  }
  
  prependOnceListener(_event: string | symbol, _listener: (...args: any[]) => void): this {
    return this;
  }
  
  eventNames(): Array<string | symbol> {
    return [];
  }
  
  off(_event: string | symbol, _listener: (...args: any[]) => void): this {
    return this;
  }
  
  addListener(_event: string | symbol, _listener: (...args: any[]) => void): this {
    return this;
  }
  getEventListeners = jest.fn().mockReturnValue([]);
  addAbortListener = jest.fn().mockReturnThis();
  addAbortSignal = jest.fn().mockReturnThis();
}

export const mockLogger = new MockLogger();
export const mockAPI = new MockAPI();
