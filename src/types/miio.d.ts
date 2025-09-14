declare module 'miio' {
  import { EventEmitter } from 'events';

  export interface Device extends EventEmitter {
    state(): Promise<{
      state: number;
      error?: string;
      [key: string]: any;
    }>;
    
    battery(): Promise<{ level: number }>;
    chargingState(): Promise<'charging' | 'not_charging'>;
    
    // Vacuum control methods
    activateCleaning(): Promise<void>;
    pause(): Promise<void>;
    charge(): Promise<void>;
    
    // Device information
    firmwareVersion(): Promise<string>;
    
    // Maintenance information
    mainBrushLife(): Promise<number>;
    sideBrushLife(): Promise<number>;
    filterLife(): Promise<number>;
    
    // Connection management
    destroy(): Promise<void>;
    
    // EventEmitter methods
    on(event: 'error', listener: (error: Error) => void): this;
    on(event: 'disconnect', listener: () => void): this;
    on(event: string, listener: (...args: any[]) => void): this;
  }

  export interface DeviceOptions {
    address: string;
    token: string;
    model?: string;
    retries?: number;
    timeout?: number;
    cache?: any;
  }

  export class Cache {
    // Minimal implementation of Cache class
    get(key: string): Promise<any>;
    set(key: string, value: any): Promise<void>;
    clear(): Promise<void>;
  }

  export function device(options: DeviceOptions): Promise<Device>;
  
  // Export all types and values
  export * from 'miio/lib/types';
  
  // Re-export the device function as default
  const miio: {
    device: typeof device;
    devices: (options: { cacheTime?: number }) => Promise<Device[]>;
  };
  
  export default miio;
}
