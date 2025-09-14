import * as crypto from 'crypto';
import fetch from 'node-fetch';
import * as randomstring from 'randomstring';
import * as querystring from 'querystring';
import { Logger } from 'homebridge';
import { TwoFactorRequired } from '../utils/Errors';
import { CustomCryptRC4 } from '../utils/CustomCryptRC4';


export class MiCloud {
  private logger: Logger;
  private ssecurity: string | null = null;
  private userId: string | null = null;
  private serviceToken: string | null = null;
  private country = 'cn';
  private useUnencryptedRequests = false;
  private availableCountries = ['ru', 'us', 'tw', 'sg', 'cn', 'de', 'in', 'i2'];
  private AGENT_ID: string;
  private USERAGENT: string;
  private CLIENT_ID: string;

  constructor(logger: Logger) {
    this.logger = logger;
    this.AGENT_ID = randomstring.generate({
      length: 13,
      charset: 'ABCDEF',
    });
    this.USERAGENT = `Android-7.1.1-1.0.0-ONEPLUS A3010-136-${this.AGENT_ID} APP/com.xiaomi.mihome APPV/10.5.201`;
    this.CLIENT_ID = randomstring.generate({
      length: 6,
      charset: 'alphabetic',
      capitalization: 'uppercase',
    });
  }

  isLoggedIn(): boolean {
    return !!this.serviceToken;
  }

  setCountry(country = 'cn') {
    if (!this.availableCountries.includes(country)) {
      throw new Error(`The country ${country} is not supported, list of supported countries is ${this.availableCountries.join(', ')}`);
    }
    this.country = country;
  }

  async login(username: string, password: string): Promise<void> {
    this.logger.debug(`(MiCloud) Log in to MiCloud with username ${username}.`);
    const { sign } = await this._loginStep1();
    const { ssecurity, userId, location } = await this._loginStep2(username, password, sign);
    const { serviceToken } = await this._loginStep3(sign.indexOf('http') === -1 ? location : sign);
    this.logger.debug(`(MiCloud) Login successful!`);
    this.ssecurity = ssecurity;
    this.userId = userId;
    this.serviceToken = serviceToken;
  }

  async getDevices(deviceIds?: string[]) {
    const req = deviceIds ? { dids: deviceIds } : { getVirtualModel: false, getHuamiDevices: 0 };
    const data = await this.request('/home/device_list', req);
    return data.result.list;
  }

  private async request(path: string, data: any) {
    if (this.useUnencryptedRequests) {
      return await this._requestUnencrypted(path, data);
    } else {
      return await this._requestEncrypted(path, data);
    }
  }

  private _getApiUrl(country: string) {
    country = country.trim().toLowerCase();
    return `https://${country === 'cn' ? '' : `${country}.`}api.io.mi.com/app`;
  }

  private async _loginStep1() {
    const url = 'https://account.xiaomi.com/pass/serviceLogin?sid=xiaomiio&_json=true';
    const res = await fetch(url);
    const content = await res.text();
    const data = JSON.parse(content.replace('&&&START&&&', ''));
    if (!data._sign) {
      throw new Error('Login step 1 failed');
    }
    return { sign: data._sign };
  }

  private async _loginStep2(username: string, password: string, sign: string): Promise<any> {
    const formData = querystring.stringify({
      hash: crypto.createHash('md5').update(password).digest('hex').toUpperCase(),
      _json: 'true',
      sid: 'xiaomiio',
      callback: 'https://sts.api.io.mi.com/sts',
      qs: '%3Fsid%3Dxiaomiio%26_json%3Dtrue',
      _sign: sign,
      user: username,
    });
    const url = 'https://account.xiaomi.com/pass/serviceLoginAuth2';
    const res = await fetch(url, {
      method: 'POST',
      body: formData,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': this.USERAGENT,
        Cookie: `sdkVersion=accountsdk-18.8.15; deviceId=${this.CLIENT_ID};`,
      },
    });
    const content = await res.text();
    const data = JSON.parse(content.replace('&&&START&&&', ''));
    if (!data.ssecurity && data.notificationUrl) {
      throw new TwoFactorRequired(data.notificationUrl);
    }
    if (!data.ssecurity || !data.userId || !data.location) {
      throw new Error('Login step 2 failed');
    }
    return data;
  }

  private async _loginStep3(location: string): Promise<{ serviceToken: string; }> {
    const res = await fetch(location);
    const headers = res.headers.raw();
    const cookies = headers['set-cookie'];
    let serviceToken;
    cookies.forEach((cookieStr: string) => {
      const cookie = cookieStr.split('; ')[0];
      const [key, value] = cookie.split('=');
      if (key === 'serviceToken') {
        serviceToken = value;
      }
    });
    if (!serviceToken) {
      throw new Error('Login step 3 failed');
    }
    return { serviceToken };
  }

  private async _requestEncrypted(path: string, data: any) {
    if (!this.isLoggedIn()) throw new Error('Not logged in');
    const url = this._getApiUrl(this.country) + path;
    const nonce = this._generateNonce();
    const signedNonce = this._signedNonce(this.ssecurity!, nonce);
    const body = this._generateRc4Body(url, signedNonce, nonce, { data: JSON.stringify(data) }, this.ssecurity!);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'User-Agent': this.USERAGENT,
        'x-xiaomi-protocal-flag-cli': 'PROTOCAL-HTTP2',
        'Content-Type': 'application/x-www-form-urlencoded',
        'MIOT-ENCRYPT-ALGORITHM': 'ENCRYPT-RC4',
        Cookie: `userId=${this.userId}; serviceToken=${this.serviceToken}`,
      },
      body: querystring.stringify(body),
    });
    const responseText = await res.text();
    const decryptedText = this._decryptRc4(signedNonce, responseText);
    return JSON.parse(decryptedText);
  }

  private _generateNonce() {
    const buf = Buffer.allocUnsafe(12);
    buf.write(crypto.randomBytes(8).toString('hex'), 0, 'hex');
    buf.writeInt32BE(Date.now() / 60000, 8);
    return buf.toString('base64');
  }

  private _signedNonce(ssecret: string, nonce: string) {
    const s = Buffer.from(ssecret, 'base64');
    const n = Buffer.from(nonce, 'base64');
    return crypto.createHash('sha256').update(s).update(n).digest('base64');
  }

  private _generateRc4Body(url: string, signedNonce: string, nonce: string, params: any, ssecurity: string): any {
    params['rc4_hash__'] = this._generateEncSignature(url, 'POST', signedNonce, params);
    for (const [key, value] of Object.entries(params)) {
      params[key] = this._encryptRc4(signedNonce, value as string);
    }
    params['signature'] = this._generateEncSignature(url, 'POST', signedNonce, params);
    params['ssecurity'] = ssecurity;
    params['_nonce'] = nonce;
    return params;
  }

  private _generateEncSignature(url: string, method: string, signedNonce: string, params: any): string {
    const signatureArr = [method.toUpperCase(), url.split('com')[1].replace('/app/', '/')];
    Object.keys(params).sort().forEach(key => signatureArr.push(`${key}=${params[key]}`));
    signatureArr.push(signedNonce);
    return crypto.createHash('sha1').update(signatureArr.join('&')).digest('base64');
  }

  private _encryptRc4(password: string, payload: string) {
    return CustomCryptRC4.create(Buffer.from(password, 'base64'), 1024).encode(payload);
  }

  private _decryptRc4(password: string, payload: string) {
    return CustomCryptRC4.create(Buffer.from(password, 'base64'), 1024).decode(payload);
  }

  private async _requestUnencrypted(path: string, data: any) {
    if (!this.isLoggedIn()) throw new Error('Not logged in');
    const url = this._getApiUrl(this.country) + path;
    const nonce = this._generateNonce();
    const signedNonce = this._signedNonce(this.ssecurity!, nonce);
    const params = { data: JSON.stringify(data) };
    const signature = this._generateSignature(path, signedNonce, nonce, params);
    const body = { _nonce: nonce, data: params.data, signature };
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'User-Agent': this.USERAGENT,
        'x-xiaomi-protocal-flag-cli': 'PROTOCAL-HTTP2',
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: `userId=${this.userId}; serviceToken=${this.serviceToken}`,
      },
      body: querystring.stringify(body),
    });
    return res.json();
  }

  private _generateSignature(path: string, signedNonce: string, nonce: string, params: any): string {
    const exps = [path, signedNonce, nonce];
    Object.keys(params).sort().forEach(key => exps.push(`${key}=${params[key]}`));
    return crypto.createHmac('sha256', Buffer.from(signedNonce, 'base64')).update(exps.join('&')).digest('base64');
  }
}
