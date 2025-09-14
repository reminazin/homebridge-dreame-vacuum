import { API, DynamicPlatformPlugin, Logger, PlatformAccessory, PlatformConfig, Service, Characteristic, CharacteristicValue } from 'homebridge';
import * as miio from 'miio';
import { DreameVacuumConfig, validateConfig } from './config';
import { MiCloud } from './lib/protocol/MiCloud';
import { TwoFactorRequired } from './lib/utils/Errors';

const PLATFORM_NAME = 'DreameVacuumPlatform';
const PLUGIN_NAME = 'homebridge-dreame-vacuum';


// #region Constants
const FAN_SPEEDS = {
  silent: 0,
  standard: 1,
  turbo: 2,
  max: 3,
  custom: 4,
} as const;

const WATER_LEVELS = {
  low: 1,
  medium: 2,
  high: 3,
} as const;
// #endregion

// #region DreameVacuumDevice
class DreameVacuumDevice {
  private device: any;

  constructor(private readonly address: string, private readonly token: string, private readonly log: Logger) {}

  async connect(): Promise<boolean> {
    try {
      this.log.info(`Connecting to vacuum at ${this.address}...`);
      this.device = await miio.device({
        address: this.address,
        token: this.token,
        model: 'dreame.vacuum.*',
      });
      this.log.info('Connected to vacuum successfully');
      return true;
    } catch (error) {
      this.log.error('Error connecting to vacuum:', error);
      return false;
    }
  }

  async getState(): Promise<any> {
    if (!this.device) throw new Error('Device not connected');
    return this.device.state();
  }

  async startCleaning(): Promise<void> {
    if (!this.device) throw new Error('Device not connected');
    await this.device.call('app_start', []);
  }

  async returnToDock(): Promise<void> {
    if (!this.device) throw new Error('Device not connected');
    await this.device.call('app_charge', []);
  }

  async getBatteryLevel(): Promise<number> {
    const state = await this.getState();
    return state.batteryLevel || 0;
  }

  async isCharging(): Promise<boolean> {
    const state = await this.getState();
    return state.isCharging || false;
  }

  async getRooms(): Promise<Array<{ id: string; name: string }>> {
    if (!this.device) throw new Error('Device not connected');
    const rooms = await this.device.call('get_room_mapping', []);
    return rooms.map((room: any) => ({ id: room[0].toString(), name: room[1] }));
  }

  async cleanRoom(roomId: string): Promise<void> {
    if (!this.device) throw new Error('Device not connected');
    await this.device.call('app_segment_clean', [parseInt(roomId, 10)]);
  }

  async setFanSpeed(speed: keyof typeof FAN_SPEEDS): Promise<void> {
    if (!this.device) throw new Error('Device not connected');
    await this.device.call('set_fan_speed', [FAN_SPEEDS[speed]]);
  }

  async getFanSpeed(): Promise<keyof typeof FAN_SPEEDS> {
    const state = await this.getState();
    const fanSpeed = state.fanSpeed;
    const speed = Object.entries(FAN_SPEEDS).find(([_, v]) => v === fanSpeed);
    return (speed ? speed[0] : 'standard') as keyof typeof FAN_SPEEDS;
  }

  async setWaterLevel(level: keyof typeof WATER_LEVELS): Promise<void> {
    if (!this.device) throw new Error('Device not connected');
    await this.device.call('set_water_level', [WATER_LEVELS[level]]);
  }

  async getWaterLevel(): Promise<keyof typeof WATER_LEVELS> {
    const state = await this.getState();
    const waterLevel = state.waterLevel;
    const level = Object.entries(WATER_LEVELS).find(([_, v]) => v === waterLevel);
    return (level ? level[0] : 'medium') as keyof typeof WATER_LEVELS;
  }

  async cleanZone(coordinates: [number, number, number, number], cleanings = 1): Promise<void> {
    if (!this.device) throw new Error('Device not connected');
    await this.device.call('app_zoned_clean', [coordinates[0], coordinates[1], coordinates[2], coordinates[3], cleanings]);
  }

  async cleanSpot(x: number, y: number): Promise<void> {
    if (!this.device) throw new Error('Device not connected');
    await this.device.call('app_spot', [x, y]);
  }

  async getFilterInfo(): Promise<{ life: number }> {
    const state = await this.getState();
    return { life: state.filterLifeLevel || 0 };
  }
}
// #endregion

// #region DreameVacuumAccessory
class DreameVacuumAccessory {
  private readonly Service: typeof Service;
  private readonly Characteristic: typeof Characteristic;
  private device: DreameVacuumDevice | null = null;

  private fanService: Service;
  private batteryService: Service;
  private maintenanceService: Service;
  private mopService?: Service;
  private waterLevelService?: Service;
  private roomServices: Map<string, Service> = new Map();
  private zoneServices: Map<string, Service> = new Map();
  private spotServices: Map<string, Service> = new Map();

  constructor(
    private readonly platform: DreameVacuumPlatform,
    private readonly accessory: PlatformAccessory,
    private readonly log: Logger,
    private readonly config: DreameVacuumConfig,
  ) {
    this.Service = this.platform.api.hap.Service;
    this.Characteristic = this.platform.api.hap.Characteristic;

    this.accessory.getService(this.Service.AccessoryInformation)!
      .setCharacteristic(this.Characteristic.Manufacturer, 'Dreame')
      .setCharacteristic(this.Characteristic.Model, accessory.context.device.model || 'Vacuum')
      .setCharacteristic(this.Characteristic.SerialNumber, accessory.context.device.deviceId || 'Unknown');

    this.fanService = this.accessory.getService(this.Service.Fanv2) || this.accessory.addService(this.Service.Fanv2, this.config.name);
    this.batteryService = this.accessory.getService(this.Service.Battery) || this.accessory.addService(this.Service.Battery, 'Battery');
    this.maintenanceService = this.accessory.getService(this.Service.FilterMaintenance) || this.accessory.addService(this.Service.FilterMaintenance, 'Maintenance');

    if (this.config.enableMop) {
      this.mopService = this.accessory.getService('mop') || this.accessory.addService(this.Service.Switch, `${this.config.name} Mop`, 'mop');
      this.waterLevelService = this.accessory.getService('water') || this.accessory.addService(this.Service.Fanv2, `${this.config.name} Water Level`, 'water');
    }

    this.initializeHandlers();
    this.initializeDevice();
  }

  initializeHandlers() {
    this.fanService.getCharacteristic(this.Characteristic.Active)
      .onGet(this.getActive.bind(this))
      .onSet(this.setActive.bind(this));

    this.fanService.getCharacteristic(this.Characteristic.RotationSpeed)
      .onGet(this.getRotationSpeed.bind(this))
      .onSet(this.setRotationSpeed.bind(this));

    this.batteryService.getCharacteristic(this.Characteristic.BatteryLevel)
      .onGet(this.getBatteryLevel.bind(this));
    this.batteryService.getCharacteristic(this.Characteristic.StatusLowBattery)
      .onGet(this.getBatteryStatus.bind(this));
    this.batteryService.getCharacteristic(this.Characteristic.ChargingState)
      .onGet(this.getChargingState.bind(this));

    this.maintenanceService.getCharacteristic(this.Characteristic.FilterChangeIndication)
      .onGet(this.getFilterChangeStatus.bind(this));
    this.maintenanceService.getCharacteristic(this.Characteristic.FilterLifeLevel)
      .onGet(this.getFilterLifeLevel.bind(this));

    if (this.config.enableMop && this.mopService && this.waterLevelService) {
      this.mopService.getCharacteristic(this.Characteristic.On)
        .onGet(this.getMopState.bind(this))
        .onSet(this.setMopState.bind(this));

      this.waterLevelService.getCharacteristic(this.Characteristic.Active)
        .onGet(this.getMopState.bind(this))
        .onSet(this.setMopState.bind(this));
      this.waterLevelService.getCharacteristic(this.Characteristic.RotationSpeed)
        .onGet(this.getWaterLevelRotationSpeed.bind(this))
        .onSet(this.setWaterLevelRotationSpeed.bind(this));
    }
  }

  async initializeDevice() {
    const { address, token } = this.accessory.context.device;
    if (address && token) {
      this.device = new DreameVacuumDevice(address, token, this.log);
      if (await this.device.connect()) {
        this.updateState();
        setInterval(() => this.updateState(), (this.config.refreshInterval || 60) * 1000);
        this.initializeRoomServices();
        this.initializeZoneServices();
        this.initializeSpotServices();
      }
    }
  }

  async updateState() {
    if (!this.device) return;
    try {
      const state = await this.device.getState();
      this.fanService.updateCharacteristic(this.Characteristic.Active, state.isCleaning ? 1 : 0);
      this.batteryService.updateCharacteristic(this.Characteristic.BatteryLevel, state.batteryLevel);
      this.batteryService.updateCharacteristic(this.Characteristic.StatusLowBattery, state.batteryLevel < 20 ? 1 : 0);
      this.batteryService.updateCharacteristic(this.Characteristic.ChargingState, state.isCharging ? 1 : 0);
      // ... update other services
    } catch (e: any) {
      this.log.error('Error updating state:', e.message);
    }
  }

  // #region Getters and Setters
  async getActive(): Promise<CharacteristicValue> {
    if (!this.device) return 0;
    const state = await this.device.getState();
    return state.isCleaning ? 1 : 0;
  }

  async setActive(value: CharacteristicValue) {
    if (!this.device) return;
    if (value) {
      await this.device.startCleaning();
    } else {
      await this.device.returnToDock();
    }
  }


  async getRotationSpeed(): Promise<CharacteristicValue> {
    if (!this.device) return 0;
    const speed = await this.device.getFanSpeed();
    if (speed === 'silent') return 25;
    if (speed === 'standard') return 50;
    if (speed === 'turbo') return 75;
    if (speed === 'max') return 100;
    return 50;
  }

  async setRotationSpeed(value: CharacteristicValue) {
    if (!this.device) return;
    const speedValue = value as number;
    if (speedValue <= 25) await this.device.setFanSpeed('silent');
    else if (speedValue <= 50) await this.device.setFanSpeed('standard');
    else if (speedValue <= 75) await this.device.setFanSpeed('turbo');
    else await this.device.setFanSpeed('max');
  }

  async getBatteryLevel(): Promise<number> {
    if (!this.device) {
      throw new this.platform.api.hap.HapStatusError(this.platform.api.hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE);
    }
    const state = await this.device.getState();
    return state.batteryLevel || 0;
  }

  async getBatteryStatus(): Promise<number> {
    if (!this.device) {
      throw new this.platform.api.hap.HapStatusError(this.platform.api.hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE);
    }
    const state = await this.device.getState();
    return state.batteryLevel < 20 
      ? this.Characteristic.StatusLowBattery.BATTERY_LEVEL_LOW 
      : this.Characteristic.StatusLowBattery.BATTERY_LEVEL_NORMAL;
  }

  async getChargingState(): Promise<CharacteristicValue> {
    if (!this.device) return this.Characteristic.ChargingState.NOT_CHARGING;
    const state = await this.device.getState();
    return state.isCharging 
      ? this.Characteristic.ChargingState.CHARGING 
      : this.Characteristic.ChargingState.NOT_CHARGING;
  }

  async getMopState(): Promise<CharacteristicValue> {
    if (!this.device) return false;
    const state = await this.device.getState();
    return state.isCleaning;
  }

  async setMopState(value: CharacteristicValue) {
    // This is a placeholder as we can't control mop-only mode directly on all models.
    // We link it to the main cleaning state for now.
    await this.setActive(value);
  }

  async getWaterLevelRotationSpeed(): Promise<CharacteristicValue> {
    if (!this.device) return 0;
    const level = await this.device.getWaterLevel();
    if (level === 'low') return 33;
    if (level === 'medium') return 66;
    if (level === 'high') return 100;
    return 66;
  }

  async setWaterLevelRotationSpeed(value: CharacteristicValue) {
    if (!this.device) return;
    const levelValue = value as number;
    if (levelValue <= 33) await this.device.setWaterLevel('low');
    else if (levelValue <= 66) await this.device.setWaterLevel('medium');
    else await this.device.setWaterLevel('high');
  }

  async getFilterChangeStatus(): Promise<CharacteristicValue> {
    if (!this.device) return this.Characteristic.FilterChangeIndication.FILTER_OK;
    const info = await this.device.getFilterInfo();
    return info.life < 10 ? this.Characteristic.FilterChangeIndication.CHANGE_FILTER : this.Characteristic.FilterChangeIndication.FILTER_OK;
  }

  async getFilterLifeLevel(): Promise<CharacteristicValue> {
    if (!this.device) return 0;
    const info = await this.device.getFilterInfo();
    return info.life;
  }
  // #endregion

  // #region Service Initializers
  async initializeRoomServices() {
    if (!this.device) return;
    const rooms = await this.device.getRooms();
    for (const room of rooms) {
      const roomService = this.accessory.getService(room.name) || this.accessory.addService(this.Service.Switch, room.name, room.id);
      this.roomServices.set(room.id, roomService);
      roomService.getCharacteristic(this.Characteristic.On)
        .onSet(async () => {
          await this.device?.cleanRoom(room.id);
          setTimeout(() => roomService.updateCharacteristic(this.Characteristic.On, false), 1000);
        });
    }
  }

  initializeZoneServices() {
    if (!this.config.zones) return;
    for (const zone of this.config.zones) {
      const zoneId = `zone_${zone.name.replace(/\s/g, '_')}`;
      const zoneService = this.accessory.getService(zone.name) || this.accessory.addService(this.Service.Switch, zone.name, zoneId);
      this.zoneServices.set(zoneId, zoneService);
      zoneService.getCharacteristic(this.Characteristic.On)
        .onSet(async () => {
          await this.device?.cleanZone(zone.coordinates, zone.cleanings);
          setTimeout(() => zoneService.updateCharacteristic(this.Characteristic.On, false), 1000);
        });
    }
  }

  initializeSpotServices() {
    if (!this.config.spots) return;
    for (const spot of this.config.spots) {
      const spotId = `spot_${spot.name.replace(/\s/g, '_')}`;
      const spotService = this.accessory.getService(spot.name) || this.accessory.addService(this.Service.Switch, spot.name, spotId);
      this.spotServices.set(spotId, spotService);
      spotService.getCharacteristic(this.Characteristic.On)
        .onSet(async () => {
          await this.device?.cleanSpot(spot.coordinates[0], spot.coordinates[1]);
          setTimeout(() => spotService.updateCharacteristic(this.Characteristic.On, false), 1000);
        });
    }
  }
  // #endregion
}
// #endregion

// #region DreameVacuumPlatform
export class DreameVacuumPlatform implements DynamicPlatformPlugin {
  public readonly Service: typeof Service = this.api.hap.Service;
  public readonly Characteristic: typeof Characteristic = this.api.hap.Characteristic;
  public readonly accessories: PlatformAccessory[] = [];
  private readonly miCloud: MiCloud;

  constructor(
    public readonly log: Logger,
    public readonly config: PlatformConfig,
    public readonly api: API,
  ) {
    this.log.debug('Finished initializing platform:', this.config.name);
    this.miCloud = new MiCloud(this.log);

    this.api.on('didFinishLaunching', () => {
      this.log.debug('Executed didFinishLaunching callback');
      this.discoverDevices();
    });
  }

  configureAccessory(accessory: PlatformAccessory) {
    this.log.info('Loading accessory from cache:', accessory.displayName);
    this.accessories.push(accessory);
  }

  async discoverDevices() {
    const config = this.config as DreameVacuumConfig;
    try {
      validateConfig(config);
    } catch (error: any) {
      this.log.error(error.message);
      return;
    }

    const { email, password, countryCode, token, deviceId, address } = config;

    if (email && password) {
      this.log.info('Attempting to discover devices via Mi Cloud...');
      try {
        await this.miCloud.login(email, password);
        this.miCloud.setCountry(countryCode || 'cn');
        const devices = await this.miCloud.getDevices();
        
        for (const device of devices) {
          if (device.model.includes('dreame.vacuum')) {
            this.log.info(`Found Dreame vacuum: ${device.name} (${device.model})`);
            const deviceConfig: DreameVacuumConfig = {
              ...config,
              name: device.name,
              token: device.token,
              deviceId: device.did,
              address: device.localip,
            };
            this.setupAccessory(deviceConfig);
          }
        }
      } catch (e: any) {
        this.log.error('Failed to discover devices via Mi Cloud:', e.message);
        if (e instanceof TwoFactorRequired) {
          this.log.error('Please visit the provided URL and complete the 2FA challenge, then restart Homebridge.');
        }
      }
    } else if (token && deviceId && address) {
      this.log.info('Setting up device manually from config...');
      this.setupAccessory(config as DreameVacuumConfig);
    }
  }

  setupAccessory(deviceConfig: DreameVacuumConfig) {
    const uuid = this.api.hap.uuid.generate(deviceConfig.deviceId!);
    const existingAccessory = this.accessories.find(accessory => accessory.UUID === uuid);

    if (existingAccessory) {
      this.log.info('Restoring existing accessory from cache:', existingAccessory.displayName);
      existingAccessory.context.device = deviceConfig; // Update context with latest config
      new DreameVacuumAccessory(this, existingAccessory, this.log, deviceConfig);
    } else {
      this.log.info('Adding new accessory:', deviceConfig.name);
      const accessory = new this.api.platformAccessory(deviceConfig.name, uuid);
      accessory.context.device = deviceConfig;
      new DreameVacuumAccessory(this, accessory, this.log, deviceConfig);
      this.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, [accessory]);
    }
  }
}

export default (api: API) => {
  api.registerPlatform(PLUGIN_NAME, DreameVacuumPlatform);
};
// #endregion
