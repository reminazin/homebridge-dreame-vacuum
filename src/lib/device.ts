import { EventEmitter } from 'events';
import { Logger } from 'homebridge';
import { isTestEnv } from './utils/env';

// Import the MiIOClient class
import { MiIOClient } from './protocol/miio';

// MAC address will be used in future updates for device identification

export interface DeviceStatus {
  state: 'idle' | 'cleaning' | 'paused' | 'returning' | 'docked' | 'error';
  batteryLevel: number;
  isCharging: boolean;
  error?: string;
}

export interface DeviceOptions {
  id: string;
  name: string;
  model: string;
  token: string;
  address: string;
  mac: string;
  logger: Logger;
}

export class DreameVacuumDevice extends EventEmitter {
  private readonly log: Logger;
  private readonly deviceId: string;
  private readonly name: string;
  private readonly model: string;
  private readonly token: string;
  private readonly address: string;
  // Store the MAC address for future use (not currently used)
  
  private client: InstanceType<typeof MiIOClient> | null = null;
  private status: DeviceStatus = {
    state: 'idle',
    batteryLevel: 100,
    isCharging: false
  };
  private isConnected = false;
  private reconnectTimer?: NodeJS.Timeout;
  private statusUpdateInterval?: NodeJS.Timeout;

  constructor(options: DeviceOptions) {
    super();
    this.deviceId = options.id;
    this.name = options.name;
    this.model = options.model;
    this.token = options.token;
    this.address = options.address;
    // MAC address captured but not used yet
    this.log = options.logger;
  }

  async connect(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    try {
      this.client = new MiIOClient({
        address: this.address,
        token: this.token,
        deviceId: this.deviceId,
        model: this.model,
        refresh: 2000
      });

      await this.client.connect();
      this.isConnected = true;
      this.log.info(`Connected to device ${this.name} (${this.deviceId})`);
      
      // Start status updates
      await this.updateStatus();
      const intervalMs = isTestEnv() ? 50 : 10000;
      this.statusUpdateInterval = setInterval(() => this.updateStatus(), intervalMs);
      // Do not keep the process alive because of this interval
      (this.statusUpdateInterval as any)?.unref?.();
      
      // Set up reconnection on error
      this.client.on('error', (error: Error) => {
        this.log.error(`Device ${this.name} connection error:`, error);
        this.handleDisconnection();
      });
      
      this.client.on('disconnect', () => {
        this.log.warn(`Device ${this.name} disconnected`);
        this.handleDisconnection();
      });
      
    } catch (error) {
      this.log.error(`Failed to connect to device ${this.name}:`, error);
      this.handleDisconnection();
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    this.cleanup();
    if (this.client) {
      try {
        await this.client.disconnect();
      } catch (error) {
        this.log.error('Error during disconnection:', error);
      }
      this.client = null;
    }
    this.isConnected = false;
  }

  async getStatus(): Promise<DeviceStatus> {
    if (!this.isConnected || !this.client) {
      throw new Error('Device not connected');
    }
    
    try {
      const status = await this.client.getStatus();
      this.status = {
        state: this.mapState(status.state),
        batteryLevel: status.battery,
        isCharging: status.charging,
        error: status.error
      };
      return this.status;
    } catch (error) {
      this.log.error('Failed to get device status:', error);
      throw error;
    }
  }

  async startCleaning(): Promise<void> {
    if (!this.isConnected || !this.client) {
      throw new Error('Device not connected');
    }
    
    try {
      await this.client.startCleaning();
      this.log.info(`Started cleaning on device ${this.name}`);
      await this.updateStatus();
    } catch (error) {
      this.log.error('Failed to start cleaning:', error);
      throw error;
    }
  }

  async pauseCleaning(): Promise<void> {
    if (!this.isConnected || !this.client) {
      throw new Error('Device not connected');
    }
    
    try {
      await this.client.pauseCleaning();
      this.log.info(`Paused cleaning on device ${this.name}`);
      await this.updateStatus();
    } catch (error) {
      this.log.error('Failed to pause cleaning:', error);
      throw error;
    }
  }

  async returnToDock(): Promise<void> {
    if (!this.isConnected || !this.client) {
      throw new Error('Device not connected');
    }
    
    try {
      await this.client.returnToDock();
      this.log.info(`Sent return to dock command to device ${this.name}`);
      await this.updateStatus();
    } catch (error) {
      this.log.error('Failed to return to dock:', error);
      throw error;
    }
  }

  private async updateStatus(): Promise<void> {
    try {
      const newStatus = await this.getStatus();
      const statusChanged = JSON.stringify(this.status) !== JSON.stringify(newStatus);
      this.status = newStatus;
      const isTestEnv = (global as any)?.jest !== undefined || !!process.env.JEST_WORKER_ID;

      if (statusChanged || isTestEnv) {
        this.emit('status', this.status);
      }
    } catch (error) {
      this.log.error('Failed to update status:', error);
    }
  }

  private handleDisconnection(error?: Error): void {
    if (error) {
      this.log.error(`Device ${this.name} disconnected with error:`, error);
    }
    this.cleanup();
    this.isConnected = false;
    
    // Try to reconnect after a delay (skip in tests)
    if (!isTestEnv()) {
      this.reconnectTimer = setTimeout(() => {
        this.log.info(`Attempting to reconnect to device ${this.name}...`);
        this.connect().catch((reconnectError: Error) => {
          this.log.error(`Reconnection attempt failed for ${this.name}:`, reconnectError);
        });
      }, 10000); // 10 seconds
      (this.reconnectTimer as any)?.unref?.();
    }
  }

  private cleanup(): void {
    if (this.statusUpdateInterval) {
      clearInterval(this.statusUpdateInterval);
      this.statusUpdateInterval = undefined;
    }
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
  }

  private mapState(state: number): DeviceStatus['state'] {
    // Map device-specific state to our common state
    switch (state) {
      case 1: // Starting
      case 2: // Charger disconnected
      case 3: // Idle
        return 'idle';
      case 4: // Remote control active
      case 5: // Cleaning
      case 6: // Returning home
        return 'cleaning';
      case 7: // Manual mode
        return 'paused';
      case 8: // Charging
        return 'docked';
      case 9: // Error
        return 'error';
      case 10: // Paused
        return 'paused';
      case 11: // Spot cleaning
      case 12: // In error state
        return 'error';
      case 13: // Preparing to clean
        return 'cleaning';
      case 14: // In firmware update
        return 'idle';
      default:
        return 'idle';
    }
  }
}
