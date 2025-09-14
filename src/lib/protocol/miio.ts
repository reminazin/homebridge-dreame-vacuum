import { EventEmitter } from 'events';
import miio from 'miio';

// Minimal interface capturing only what we use from the miio device
interface MiioDevice extends EventEmitter {
  destroy(): Promise<void> | void;
  state(): Promise<{ state?: number; error?: string } | any>;
  battery(): Promise<{ level?: number } | any>;
  chargingState(): Promise<string>;
  activateCleaning(): Promise<void> | void;
  pause(): Promise<void> | void;
  charge(): Promise<void> | void;
  firmwareVersion(): Promise<string> | string;
  mainBrushLife(): Promise<number> | number;
  sideBrushLife(): Promise<number> | number;
  filterLife(): Promise<number> | number;
}

// Define our interfaces
export interface MiIOOptions {
  address: string;
  token: string;
  deviceId: string;
  model: string;
  refresh: number;
}

export interface MiIOStatus {
  state: number;
  battery: number;
  charging: boolean;
  error?: string;
}

export class MiIOClient extends EventEmitter {
  private device: MiioDevice | null = null;
  private options: MiIOOptions;
  private isConnected = false;
  private retryCount = 0;
  private maxRetries = 3;
  private retryDelay = 5000; // 5 seconds

  constructor(options: MiIOOptions) {
    super();
    this.options = options;
  }

  async connect(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    try {
      // Create device with proper options
      this.device = await miio.device({
        address: this.options.address,
        token: this.options.token,
        model: this.options.model,
        retries: 3,
        timeout: 5000
      });

      this.isConnected = true;
      this.retryCount = 0;
      
      // Set up event listeners
      this.device.on('error', (error: Error) => {
        this.emit('error', error);
      });
      
      this.device.on('disconnect', () => {
        this.isConnected = false;
        this.emit('disconnect');
      });
      
      this.emit('connect');
      
    } catch (error) {
      this.retryCount++;
      if (this.retryCount <= this.maxRetries) {
        await new Promise(resolve => setTimeout(resolve, this.retryDelay));
        return this.connect();
      }
      throw new Error(`Failed to connect after ${this.maxRetries} attempts: ${error}`);
    }
  }

  async disconnect(): Promise<void> {
    if (!this.isConnected || !this.device) {
      return;
    }
    
    try {
      await this.device.destroy();
      this.isConnected = false;
      this.device = null;
      this.emit('disconnect');
    } catch (error) {
      throw new Error(`Error during disconnection: ${error}`);
    }
  }

  async getStatus(): Promise<MiIOStatus> {
    if (!this.isConnected || !this.device) {
      throw new Error('Not connected to device');
    }

    try {
      const [state, battery, chargingState] = await Promise.all([
        this.device.state(),
        this.device.battery(),
        this.device.chargingState()
      ]);
      
      return {
        state: (state as any).state || 0,
        battery: battery?.level ?? 0,
        charging: chargingState === 'charging',
        error: (state as any).error
      };
    } catch (error) {
      throw new Error(`Failed to get device status: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async startCleaning(): Promise<void> {
    if (!this.isConnected || !this.device) {
      throw new Error('Not connected to device');
    }

    try {
      await this.device.activateCleaning();
    } catch (error) {
      throw new Error(`Failed to start cleaning: ${error}`);
    }
  }

  async pauseCleaning(): Promise<void> {
    if (!this.isConnected || !this.device) {
      throw new Error('Not connected to device');
    }

    try {
      await this.device.pause();
    } catch (error) {
      throw new Error(`Failed to pause cleaning: ${error}`);
    }
  }

  async returnToDock(): Promise<void> {
    if (!this.isConnected || !this.device) {
      throw new Error('Not connected to device');
    }

    try {
      await this.device.charge();
    } catch (error) {
      throw new Error(`Failed to return to dock: ${error}`);
    }
  }

  async getFirmwareVersion(): Promise<string> {
    if (!this.isConnected || !this.device) {
      throw new Error('Not connected to device');
    }

    try {
      return await this.device.firmwareVersion();
    } catch (error) {
      throw new Error(`Failed to get firmware version: ${error}`);
    }
  }

  async getMainBrushLife(): Promise<number> {
    if (!this.isConnected || !this.device) {
      throw new Error('Not connected to device');
    }

    try {
      return await this.device.mainBrushLife();
    } catch (error) {
      throw new Error(`Failed to get main brush life: ${error}`);
    }
  }

  async getSideBrushLife(): Promise<number> {
    if (!this.isConnected || !this.device) {
      throw new Error('Not connected to device');
    }

    try {
      return await this.device.sideBrushLife();
    } catch (error) {
      throw new Error(`Failed to get side brush life: ${error}`);
    }
  }

  async getFilterLife(): Promise<number> {
    if (!this.isConnected || !this.device) {
      throw new Error('Not connected to device');
    }

    try {
      return await this.device.filterLife();
    } catch (error) {
      throw new Error(`Failed to get filter life: ${error}`);
    }
  }
}
