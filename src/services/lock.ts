import { YError } from 'yerror';
import {
  autoService,
  singleton,
  location,
  type ServiceProperties,
} from 'knifecycle/util.js';
import { noop } from '../libs/utils.js';
import { type LogService } from './log.js';
import { DelayResult, type DelayService } from './delay.js';
import { fail, ok, type Result } from 'zresult';

export interface LockErrorRegistry {
  /**
   * Thrown when waiting for a lock exceeds the configured timeout.
   * @param timeout The configured timeout value in milliseconds.
   */
  E_LOCK_TIMEOUT: [timeout: number];

  /**
   * Thrown when releasing a lock for a key that does not hold any lock.
   * @param key The lock key that was missing.
   */
  E_NO_LOCK: [key: unknown];
}
declare module 'yerror' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface YErrorRegistry extends LockErrorRegistry {}
}

interface Lock {
  releasePromise: Promise<Result<undefined, YError<'E_LOCK_TIMEOUT'>>>;
  release: () => void;
}

export interface LockServiceConfig<K> {
  LOCKS_MAP?: Map<K, Lock[]>;
  LOCK_TIMEOUT?: number;
}

type LockServiceDependencies<K> = LockServiceConfig<K> & {
  log?: LogService;
  delay: DelayService;
};

export interface LockService<K> {
  take: (
    key: K,
    timeout?: number,
  ) => Promise<Result<undefined, YError<'E_LOCK_TIMEOUT'>>>;
  release: (key: K) => Promise<Result<undefined, YError<'E_NO_LOCK'>>>;
}

/**
 * Instantiate the lock service
 * @name initLock
 * @function
 * @param  {Object}     services
 * The services to inject
 * @param  {Map}   [services.LOCKS_MAP]
 * A map to store le current locks (optional)
 * @param  {Number}   [services.LOCK_TIMEOUT=Infitiny]
 * The timeout in milliseconds for the lock to
 *  be released.
 * @param  {Function}   [services.log]
 * A logging function
 * @param  {Object}   [services.delay]
 * A delay service like the `common-services` one
 * @return {Promise<Object>}
 * A promise of the lock service
 * @example
 * import {
 *   DEFAULT_LOGGER,
 *   initLog,
 *   initDelay,
 *   initLock
 * } from 'common-services';
 * import ms from 'ms';
 * import { unwrap } from 'zresult';
 *
 * const log = await initLog({
 *   logger: DEFAULT_LOGGER
 * });
 * const delay = await initDelay({ log });
 * const lock = await initLock({
 *   LOCK_TIMEOUT: ms('5s'),
 *   delay,
 *   log,
 * });
 *
 * run();
 *
 * async function run() {
 *   // The following async jobs are done sequentially
 *   // if they have the same `resourceKey` value
 *   await Promise.all(asyncTasks.map(async (asyncTask) => {
 *     const result = await lock.take(asyncTask.resourceKey);
 *
 *     if(result.ok) {
 *       await myAsyncStuff1(asyncTask);
 *       await myAsyncStuff2(asyncTask);
 *       await myAsyncStuff3(asyncTask);
 *     }
 *
 *     // Always release lock requests even when not obtained
 *     await lock.release(asyncTask.resourceKey);
 *   });
 * }
 */
async function initLock<T>({
  LOCKS_MAP = new Map(),
  LOCK_TIMEOUT = Infinity,
  delay,
  log = noop,
}: LockServiceDependencies<T>): Promise<LockService<T>> {
  log('debug', '🔒 - Lock service initialized.');

  return {
    take,
    release,
  };

  /**
   * Take the lock on the given resource key
   * @param  {String}   key
   * A unique key for the locked resource
   * @return {Promise}
   * A promise resolving to a successful result when the lock is gained,
   * or a failure result with E_LOCK_TIMEOUT when the timeout is reached.
   */
  async function take(key: T, timeout = LOCK_TIMEOUT) {
    const keyLocks = LOCKS_MAP.get(key) || [];
    const locksLength = keyLocks.length;
    const previousLock = keyLocks[locksLength - 1];

    if (locksLength === 0) {
      LOCKS_MAP.set(key, keyLocks);
    }

    log(
      'debug',
      `🔐 - Demanding the lock on "${key}" (queue length was ${
        locksLength
      }, timeout: ${timeout})`,
    );

    const { promise: releasePromise, resolve: release } =
      Promise.withResolvers<Awaited<Lock['releasePromise']>>();
    const delayPromise: Promise<DelayResult> | undefined =
      timeout !== Infinity ? delay.create(timeout) : undefined;

    const newLock: Lock = {
      releasePromise,
      release: () => {
        if (delayPromise) {
          delay.clear(delayPromise);
        }
        release(ok(undefined));
      },
    };

    keyLocks.push(newLock);

    if (previousLock) {
      log(
        'debug',
        `🔐 - Waiting the previous lock on "${key}" (queue length was ${locksLength})`,
      );
    }

    const result = previousLock
      ? await Promise.race([
          ...(delayPromise ? [delayPromise] : []),
          previousLock.releasePromise,
        ])
      : undefined;

    if (result === 'timeout') {
      if (previousLock) {
        await previousLock.releasePromise;
      }

      return fail('E_LOCK_TIMEOUT', [timeout]);
    }

    if (result === 'cancel') {
      log(
        'error',
        `💥 - Lock delays ain't supposed to be cancelled (key: "${key}", queue length was ${locksLength})`,
      );
      if (previousLock) {
        await previousLock.releasePromise;
      }
    }

    log(
      'debug',
      `🔐 - Obtaining the lock on "${key}" (queue length was ${locksLength})`,
    );
    return ok(undefined);
  }

  /**
   * Release the lock on the given resource key
   * @param  {String}   key  A unique key for the resource to release
   * @return {Promise} A promise resolving to a successful result, or a failure result with E_NO_LOCK.
   */
  async function release(key: T) {
    const keyLocks = LOCKS_MAP.get(key) || [];
    const locksLength = keyLocks.length;

    if (!locksLength) {
      return fail('E_NO_LOCK', [key]);
    }

    log(
      'debug',
      `🔓 - Releasing the lock on "${key}" (queue length was ${locksLength})`,
    );
    (keyLocks.shift() as Lock).release();

    if (keyLocks.length === 0) {
      LOCKS_MAP.delete(key);
    }

    return ok(undefined);
  }
}

/* Architecture Note #1.8: Lock

The `lock` service allows to maintain a lock on a given
 resource in order to ensure a sequential access to it in
 asynchronous code.

The release is done by its key and the current lock is removed. There
 is no check on the fact the lock is well released. By design, it is
 your responsibility to ensure you release the locks properly. That
 said, it should not be hard to handle since the actual behavior of
 the library makes your code run sequentially.
*/
export default location(
  singleton(autoService(initLock)),
  import.meta.url,
) as unknown as ServiceProperties & typeof initLock;
