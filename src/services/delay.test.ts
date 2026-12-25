/* eslint max-nested-callbacks:0 */
import {
  describe,
  afterEach,
  beforeEach,
  test,
  expect,
  jest,
} from '@jest/globals';
import { Knifecycle, constant } from 'knifecycle';
import initDelay, { type DelayService } from './delay.js';
import { type LogService } from './log.js';
import { unwrap } from 'zresult';

describe('initDelay', () => {
  const log = jest.fn<LogService>();

  beforeEach(() => {
    log.mockReset();
  });

  test('should work', async () => {
    const delay = await initDelay({
      log,
    });

    expect('function' === typeof delay.service.create).toBeTruthy();
    expect('function' === typeof delay.service.clear).toBeTruthy();
    expect('function' === typeof delay.dispose).toBeTruthy();
    expect(log.mock.calls).toMatchInlineSnapshot(`
      [
        [
          "debug",
          "⌛ - Delay service initialized.",
        ],
      ]
    `);
  });

  describe('delay.create', () => {
    const setTimeoutStub = jest.spyOn(global, 'setTimeout');

    beforeEach(() => {
      setTimeoutStub.mockClear();
    });

    afterEach(() => {
      setTimeoutStub.mockClear();
    });

    test('should work', async () => {
      const { service: delay } = await initDelay({
        log,
      });

      log.mockReset();

      const delayPromise = delay.create(1000);

      expect(setTimeoutStub.mock.calls.length).toEqual(1);
      expect(setTimeoutStub.mock.calls[0][1]).toEqual(1000);
      expect(log.mock.calls).toMatchInlineSnapshot(`
        [
          [
            "debug",
            "⏳ - Created a delay:",
            1000,
          ],
        ]
      `);
      // Run set callback
      setTimeoutStub.mock.calls[0][0]();

      await delayPromise;
    });
  });

  describe('delay.clear', () => {
    const setTimeoutStub = jest.spyOn(global, 'setTimeout');
    const clearTimeoutStub = jest.spyOn(global, 'clearTimeout');

    afterEach(() => {
      setTimeoutStub.mockClear();
      clearTimeoutStub.mockClear();
    });

    test('should fail with bad promise', async () => {
      const { service: delay } = await initDelay({
        log,
      });

      log.mockReset();

      const result = delay.clear(Promise.resolve('cancel'));

      expect(result).toMatchInlineSnapshot(`
       {
         "error": [YError: E_BAD_DELAY ([{}]): E_BAD_DELAY],
         "ok": false,
       }
      `);
    });

    test('should work', async () => {
      const { service: delay } = await initDelay({
        log,
      });
      const delayPromise = delay.create(10000);

      await Promise.resolve();

      log.mockReset();

      await Promise.all([
        unwrap(delay.clear(delayPromise)),
        delayPromise.then((result) => {
          expect(result).toEqual('cancel');
        }),
      ]);
      expect(log.mock.calls).toMatchInlineSnapshot(`
        [
          [
            "debug",
            "⏳ - Cleared a delay",
          ],
        ]
      `);
    });
  });

  describe('delayProvider.dispose', () => {
    const setTimeoutStub = jest.spyOn(global, 'setTimeout');
    const clearTimeoutStub = jest.spyOn(global, 'clearTimeout');

    afterEach(() => {
      setTimeoutStub.mockClear();
      clearTimeoutStub.mockClear();
    });

    test('should cancel all pending delays when depth is 0', async () => {
      const delayProvider = await initDelay({
        DELAY_OPTIONS: {
          disposalDepth: 0,
        },
        log,
      });

      log.mockReset();

      const delayPromise = delayProvider.service.create(300000);

      await delayProvider.dispose?.();

      expect(await delayPromise).toMatchInlineSnapshot(`"cancel"`);
      expect(log.mock.calls).toMatchInlineSnapshot(`
       [
         [
           "debug",
           "⏳ - Created a delay:",
           300000,
         ],
         [
           "debug",
           "⏳ - Cancelling pending delays:",
           1,
         ],
         [
           "debug",
           "⏳ - Cleared a delay",
         ],
       ]
      `);
    });

    test('should let pending delays live when depth is >0', async () => {
      const delayProvider = await initDelay({
        DELAY_OPTIONS: {
          disposalDepth: Infinity,
        },
        log,
      });

      log.mockReset();

      const delayPromise = delayProvider.service.create(3);

      await delayProvider.dispose?.();

      expect(await delayPromise).toMatchInlineSnapshot(`"timeout"`);
      expect(log.mock.calls).toMatchInlineSnapshot(`
       [
         [
           "debug",
           "⏳ - Created a delay:",
           3,
         ],
         [
           "debug",
           "⏳ - Waiting for pending delays:",
           1,
         ],
       ]
      `);
    });
  });

  test('should work with Knifecycle', async () => {
    const $ = new Knifecycle();
    const { delay } = await $.register(initDelay)
      .register(constant('log', log))
      .run<{ delay: DelayService }>(['delay']);

    expect(delay);

    await $.destroy();

    expect(log.mock.calls).toMatchInlineSnapshot(`
     [
       [
         "debug",
         "⌛ - Delay service initialized.",
       ],
     ]
    `);
  });
});
