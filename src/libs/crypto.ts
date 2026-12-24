import { randomBytes as _randomBytes } from 'node:crypto';
import { YError } from 'yerror';

export interface RandomBytesErrorRegistry {
  /**
   * Thrown when random byte generation fails in the crypto layer.
   */
  E_RANDOM_BYTES_FAILURE: [length: number];
}
declare module 'yerror' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface YErrorRegistry extends RandomBytesErrorRegistry {}
}

export async function randomBytes(length: number): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    _randomBytes(length, (err, bytes) => {
      if (err) {
        reject(YError.wrap(err as Error, 'E_RANDOM_BYTES_FAILURE', [length]));
        return;
      }
      resolve(bytes);
    });
  });
}
