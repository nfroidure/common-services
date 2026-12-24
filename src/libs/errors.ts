import { type DelayErrorRegistry } from '../services/delay.js';
import { type ImporterErrorRegistry } from '../services/importer.js';
import { type LockErrorRegistry } from '../services/lock.js';
import { type PasswordErrorRegistry } from '../services/password.js';
import { type ResolveErrorRegistry } from '../services/resolve.js';
import { type SymmetricEncryptionErrorRegistry } from '../services/symmetricEncryption.js';
import { type RandomBytesErrorRegistry } from './crypto.js';

export interface CommonServicesErrorRegistry
  extends
    LockErrorRegistry,
    DelayErrorRegistry,
    ImporterErrorRegistry,
    PasswordErrorRegistry,
    RandomBytesErrorRegistry,
    ResolveErrorRegistry,
    SymmetricEncryptionErrorRegistry {}

declare module 'yerror' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface YErrorRegistry extends CommonServicesErrorRegistry {}
}
