import { randomBytes as _randomBytes } from 'node:crypto';
import { YError } from 'yerror';
import { failWith, ok, type Result } from 'zresult';

export interface RandomBytesErrorRegistry {
  /**
   * Thrown when random byte generation fails in the crypto layer.
   * @param length The asked bytes length.
   */
  E_RANDOM_BYTES_FAILURE: [length: number];
}

declare module 'yerror' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface YErrorRegistry extends RandomBytesErrorRegistry {}
}

export async function randomBytes(length: number) {
  const { promise, resolve } =
    Promise.withResolvers<Result<Buffer, YError<'E_RANDOM_BYTES_FAILURE'>>>();

  try {
    _randomBytes(length, (err, bytes) => {
      if (err) {
        resolve(failWith(YError.wrap(err, 'E_RANDOM_BYTES_FAILURE', [length])));
        return;
      }
      resolve(ok(bytes));
    });
  } catch (err) {
    return failWith(
      YError.wrap(err as Error, 'E_RANDOM_BYTES_FAILURE', [length]),
    );
  }

  return await promise;
}
