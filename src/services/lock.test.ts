import { describe, beforeEach, test, expect, jest } from '@jest/globals';
import { Knifecycle, constant } from 'knifecycle';
import initLock from './lock.js';
import initDelay from './delay.js';
import { YError } from 'yerror';
import { type DelayService } from './delay.js';
import { type LogService } from './log.js';
import { unwrap } from 'zresult';

describe('initLock', () => {
  const log = jest.fn<LogService>();
  const delay = {
    create: jest.fn<DelayService['create']>(),
    clear: jest.fn<DelayService['clear']>(),
  };

  beforeEach(() => {
    log.mockReset();
    delay.create.mockReset();
    delay.clear.mockReset();
  });

  test('should work', async () => {
    const testDelay = await initDelay({});
    const lock = await initLock<string>({
      log,
      delay,
    });

    expect(typeof lock).toEqual('object');
    expect(log.mock.calls).toMatchInlineSnapshot(`
      [
        [
          "debug",
          "🔒 - Lock service initialized.",
        ],
      ]
    `);
    log.mockClear();

    await lock.take('key');
    await lock.take('key2');
    lock.release('key');
    lock.release('key2');

    expect(log.mock.calls).toMatchInlineSnapshot(`
     [
       [
         "debug",
         "🔐 - Demanding the lock on "key" (queue length was 0, timeout: Infinity)",
       ],
       [
         "debug",
         "🔐 - Obtaining the lock on "key" (queue length was 0)",
       ],
       [
         "debug",
         "🔐 - Demanding the lock on "key2" (queue length was 0, timeout: Infinity)",
       ],
       [
         "debug",
         "🔐 - Obtaining the lock on "key2" (queue length was 0)",
       ],
       [
         "debug",
         "🔓 - Releasing the lock on "key" (queue length was 1)",
       ],
       [
         "debug",
         "🔓 - Releasing the lock on "key2" (queue length was 1)",
       ],
     ]
    `);
    log.mockClear();

    const lockOrder: number[] = [];
    const releaseOrder: number[] = [];

    await Promise.all([
      lock
        .take('key')
        .then(() => (lockOrder.push(1), testDelay.service.create(10)))
        .then(() => lock.release('key'))
        .then(() => releaseOrder.push(1)),
      lock
        .take('key')
        .then(() => (lockOrder.push(2), testDelay.service.create(10)))
        .then(() => lock.release('key'))
        .then(() => releaseOrder.push(2)),
      lock
        .take('key')
        .then(() => (lockOrder.push(3), testDelay.service.create(10)))
        .then(() => lock.release('key'))
        .then(() => releaseOrder.push(3)),
      lock
        .take('key')
        .then(() => (lockOrder.push(4), testDelay.service.create(10)))
        .then(() => lock.release('key'))
        .then(() => releaseOrder.push(4)),
    ]);

    expect({
      releaseOrder,
      lockOrder,
      logCalls: log.mock.calls,
    }).toMatchInlineSnapshot(`
     {
       "lockOrder": [
         1,
         2,
         3,
         4,
       ],
       "logCalls": [
         [
           "debug",
           "🔐 - Demanding the lock on "key" (queue length was 0, timeout: Infinity)",
         ],
         [
           "debug",
           "🔐 - Obtaining the lock on "key" (queue length was 0)",
         ],
         [
           "debug",
           "🔐 - Demanding the lock on "key" (queue length was 1, timeout: Infinity)",
         ],
         [
           "debug",
           "🔐 - Waiting the previous lock on "key" (queue length was 1)",
         ],
         [
           "debug",
           "🔐 - Demanding the lock on "key" (queue length was 2, timeout: Infinity)",
         ],
         [
           "debug",
           "🔐 - Waiting the previous lock on "key" (queue length was 2)",
         ],
         [
           "debug",
           "🔐 - Demanding the lock on "key" (queue length was 3, timeout: Infinity)",
         ],
         [
           "debug",
           "🔐 - Waiting the previous lock on "key" (queue length was 3)",
         ],
         [
           "debug",
           "🔓 - Releasing the lock on "key" (queue length was 4)",
         ],
         [
           "debug",
           "🔐 - Obtaining the lock on "key" (queue length was 1)",
         ],
         [
           "debug",
           "🔓 - Releasing the lock on "key" (queue length was 3)",
         ],
         [
           "debug",
           "🔐 - Obtaining the lock on "key" (queue length was 2)",
         ],
         [
           "debug",
           "🔓 - Releasing the lock on "key" (queue length was 2)",
         ],
         [
           "debug",
           "🔐 - Obtaining the lock on "key" (queue length was 3)",
         ],
         [
           "debug",
           "🔓 - Releasing the lock on "key" (queue length was 1)",
         ],
       ],
       "releaseOrder": [
         1,
         2,
         3,
         4,
       ],
     }
    `);
  });

  test('should fail when no lock', async () => {
    const lock = await initLock({
      log,
      delay,
    });

    try {
      unwrap(await lock.release('key'));
      throw new YError('E_UNEXPECTED_SUCCESS');
    } catch (err) {
      expect({
        errorCode: (err as YError).code,
        errorDebug: (err as YError).debug,
      }).toMatchInlineSnapshot(`
       {
         "errorCode": "E_NO_LOCK",
         "errorDebug": [
           "key",
         ],
       }
      `);
      expect(log.mock.calls).toMatchInlineSnapshot(`
        [
          [
            "debug",
            "🔒 - Lock service initialized.",
          ],
        ]
      `);
    }
  });

  test('should serialize queued locks with the default infinite timeout', async () => {
    const lock = await initLock<string>({ delay });
    const obtained: number[] = [];

    expect((await lock.take('key')).ok).toBe(true);

    const secondTake = lock.take('key').then((result) => {
      obtained.push(2);
      return result;
    });
    const thirdTake = lock.take('key').then((result) => {
      obtained.push(3);
      return result;
    });

    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(obtained).toEqual([]);
    expect(delay.create).not.toHaveBeenCalled();

    expect((await lock.release('key')).ok).toBe(true);
    expect((await secondTake).ok).toBe(true);
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(obtained).toEqual([2]);

    expect((await lock.release('key')).ok).toBe(true);
    expect((await thirdTake).ok).toBe(true);
    expect(obtained).toEqual([2, 3]);
    expect((await lock.release('key')).ok).toBe(true);
  });

  test('should keep a queued lock pending when the delay provider is disposed', async () => {
    const testDelay = await initDelay({});
    const lock = await initLock<string>({
      LOCK_TIMEOUT: 60_000,
      delay: testDelay.service,
    });

    expect((await lock.take('key')).ok).toBe(true);

    let settled = false;
    const queuedTake = lock.take('key').then((result) => {
      settled = true;
      return result;
    });

    if (!testDelay.dispose) {
      throw new Error('Missing delay disposer');
    }
    const disposePromise = testDelay.dispose();
    await Promise.resolve();
    expect(settled).toBe(false);

    expect((await lock.release('key')).ok).toBe(true);
    expect((await queuedTake).ok).toBe(true);
    expect((await lock.release('key')).ok).toBe(true);

    await disposePromise;
  });

  test('should release a queued lock with a finite timeout', async () => {
    const testDelay = await initDelay({});
    const lock = await initLock<string>({
      LOCK_TIMEOUT: 60_000,
      delay: testDelay.service,
    });

    expect((await lock.take('key')).ok).toBe(true);

    const queuedTake = lock.take('key');

    expect((await lock.release('key')).ok).toBe(true);
    expect((await queuedTake).ok).toBe(true);
    expect((await lock.release('key')).ok).toBe(true);
  });

  test('should not fail a queued lock when the previous lock times out', async () => {
    const timeout = Promise.withResolvers<'timeout' | 'cancel'>();

    delay.create.mockReturnValue(timeout.promise);

    const locks = new Map();
    const lock = await initLock<string>({
      LOCKS_MAP: locks,
      delay,
      log,
    });

    expect((await lock.take('key')).ok).toBe(true);

    const queuedTake = lock.take('key', 25);
    const laterTake = lock.take('key');

    timeout.resolve('timeout');

    expect((await lock.release('key')).ok).toBe(true);

    const result = await queuedTake;

    expect(result).toMatchObject({
      ok: false,
      error: { code: 'E_LOCK_TIMEOUT', debug: [25] },
    });

    expect((await lock.release('key')).ok).toBe(true);

    expect(await laterTake).toMatchObject({ ok: true });

    expect(locks.get('key')).toHaveLength(1);

    expect((await lock.release('key')).ok).toBe(true);

    expect(locks.has('key')).toBe(false);
  });

  test('should work with Knifecycle', async () => {
    const { lock } = await new Knifecycle()
      .register(initLock)
      .register(constant('log', log))
      .register(constant('delay', delay))
      .run(['lock']);

    expect(lock).toBeTruthy();
    expect(log.mock.calls).toMatchInlineSnapshot(`
          [
            [
              "debug",
              "🔒 - Lock service initialized.",
            ],
          ]
        `);
  });

  test('should wait for the previous lock when a queued delay is cancelled', async () => {
    const cancellation = Promise.withResolvers<'timeout' | 'cancel'>();

    delay.create.mockReturnValue(cancellation.promise);

    const lock = await initLock<string>({
      delay,
      log,
    });

    expect((await lock.take('key')).ok).toBe(true);

    let settled = false;
    const queuedTake = lock.take('key', 25).then((result) => {
      settled = true;
      return result;
    });

    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(settled).toBe(false);

    cancellation.resolve('cancel');
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(settled).toBe(false);
    expect(log.mock.calls).toContainEqual([
      'error',
      '💥 - Lock delays ain\'t supposed to be cancelled (key: "key", queue length was 1)',
    ]);

    expect((await lock.release('key')).ok).toBe(true);
    expect((await queuedTake).ok).toBe(true);

    expect((await lock.release('key')).ok).toBe(true);
  });
});
