/* Architecture Note #1: Services

Since the services in this module are very common, we
 provide a helper to import them all with a single
 line of code.

Their goal is to encapsulate unpredictable states and
 inputs/outputs of the software they are part of. They
 are primarily meant to be used with
 [`knifecycle`](https://github.com/nfroidure/knifecycle)
 but should be usable with any DI system or even rawly.
*/

export * from './libs/utils.js';
export type * from './libs/utils.js';
export * from './libs/crypto.js';
export type * from './libs/crypto.js';

/**
 * All services of the `common-services` module as
 *  properties.
 * @constant
 * @type {Object}
 * @example
 * import * as COMMON_SERVICES from 'common-services';
 * import { Knifecycle } from 'knifecycle';
 *
 * new Knifecycle().register(
 *   ...Object.keys(COMMON_SERVICES)
 *   .map(serviceName => COMMON_SERVICES[serviceName])
 * );
 */
export type * from './services/lruPool.js';
export * from './services/lruPool.js';
import initLRUPool from './services/lruPool.js';
export { initLRUPool };

export type * from './services/codeGenerator.js';
export * from './services/codeGenerator.js';
import initCodeGenerator from './services/codeGenerator.js';
export { initCodeGenerator };

export type * from './services/counter.js';
export * from './services/counter.js';
import initCounter from './services/counter.js';
export { initCounter };

export type * from './services/delay.js';
export * from './services/delay.js';
import initDelay from './services/delay.js';
export { initDelay };

export type * from './services/lock.js';
export * from './services/lock.js';
import initLock from './services/lock.js';
export { initLock };

export type * from './services/log.js';
export * from './services/log.js';
import initLog from './services/log.js';
export { initLog };

export type * from './services/logger.js';
export * from './services/logger.js';
import initLogger from './services/logger.js';
export { initLogger };

export type * from './services/time.js';
export * from './services/time.js';
import initTime from './services/time.js';
export { initTime };

export type * from './services/random.js';
export * from './services/random.js';
import initRandom from './services/random.js';
export { initRandom };

export type * from './services/randomUUID.js';
import initRandomUUID from './services/randomUUID.js';
export { initRandomUUID };

export * from './services/randomUUID.js';
export type * from './services/randomBytes.js';
export * from './services/randomBytes.js';
import initRandomBytes from './services/randomBytes.js';
export { initRandomBytes };

export type * from './services/resolve.js';
export * from './services/resolve.js';
import initResolve from './services/resolve.js';
export { initResolve };

export type * from './services/importer.js';
export * from './services/importer.js';
import initImporter from './services/importer.js';
export { initImporter };

export type * from './services/password.js';
export * from './services/password.js';
import initPassword from './services/password.js';
export { initPassword };

export type * from './services/symmetricEncryption.js';
export * from './services/symmetricEncryption.js';
import initSymmetricEncryption from './services/symmetricEncryption.js';
export { initSymmetricEncryption };
