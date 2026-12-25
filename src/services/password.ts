import { type LogService } from 'common-services';
import { pbkdf2, getHashes } from 'node:crypto';
import { location, autoService } from 'knifecycle/util.js';
import { YError } from 'yerror';
import { randomBytes } from '../libs/crypto.js';
import { fail, failWith, ok, type Result } from 'zresult';

export interface PasswordErrorRegistry {
  /**
   * Thrown when the configured password hash digest is not supported.
   * @param hashDigest The unsupported digest algorithm.
   */
  E_BAD_HASH_DIGEST: [hashDigest: string];

  /**
   * Thrown when password generation is requested with an unsupported
   * password encoding.
   * @param passwordEncoding The invalid password encoding.
   */
  E_BAD_PASSWORD_ENCODING: [passwordEncoding: string];

  /**
   * Thrown when PBKDF2 fails during password hashing.
   */
  E_PASSWORD_HASH: [];
}
declare module 'yerror' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface YErrorRegistry extends PasswordErrorRegistry {}
}
export type PasswordServiceOptions = {
  iterations: number;
  saltLength: number;
  saltEncoding: 'hex' | 'base64';
  hashLength: number;
  hashDigest: string;
  hashEncoding: 'hex' | 'base64';
} & (
  | {
      passwordLength: number;
      passwordEncoding: 'hex' | 'base64';
    }
  | {
      passwordEncoding: 'utf-8';
    }
);
export interface PasswordServiceConfig {
  PASSWORD_OPTIONS: PasswordServiceOptions;
}
export type PasswordServiceDependencies = Partial<PasswordServiceConfig> & {
  log: LogService;
};

export const DEFAULT_PASSWORD_OPTIONS = {
  iterations: 600_000,
  passwordEncoding: 'utf-8',
  saltLength: 128,
  saltEncoding: 'base64',
  hashLength: 128,
  hashDigest: 'sha256',
  hashEncoding: 'base64',
} as const satisfies PasswordServiceOptions;

export interface PasswordService {
  generateSalt: () => Promise<Result<string, YError<'E_RANDOM_BYTES_FAILURE'>>>;
  generatePassword: () => Promise<
    Result<
      string,
      YError<'E_RANDOM_BYTES_FAILURE'> | YError<'E_BAD_PASSWORD_ENCODING'>
    >
  >;
  hashPassword: (
    password: string,
    salt: string,
  ) => Promise<Result<string, YError<'E_PASSWORD_HASH'>>>;
}

export async function initPasswordService({
  PASSWORD_OPTIONS = DEFAULT_PASSWORD_OPTIONS,
  log,
}: PasswordServiceDependencies): Promise<PasswordService> {
  log('warning', '🔐 - Initializing the password service!');

  if (!getHashes().includes(PASSWORD_OPTIONS.hashDigest)) {
    log(
      'error',
      `💥 - Unavailable password hash digest (${PASSWORD_OPTIONS.hashDigest})!`,
    );
    throw new YError('E_BAD_HASH_DIGEST', [PASSWORD_OPTIONS.hashDigest]);
  }

  const passwordservice: PasswordService = {
    generateSalt: async () => {
      const result = await randomBytes(PASSWORD_OPTIONS.saltLength);

      if (!result.ok) {
        return result;
      }
      return ok(result.value.toString(PASSWORD_OPTIONS.saltEncoding));
    },
    generatePassword: async () => {
      if (PASSWORD_OPTIONS.passwordEncoding === 'utf-8') {
        log('error', `💥 - Cannot generate UTF-8 passwords!`);
        return fail('E_BAD_PASSWORD_ENCODING', [
          PASSWORD_OPTIONS.passwordEncoding,
        ]);
      }

      const result = await randomBytes(PASSWORD_OPTIONS.passwordLength);

      if (!result.ok) {
        return result;
      }
      return ok(result.value.toString(PASSWORD_OPTIONS.passwordEncoding));
    },
    hashPassword: async (password, salt) => {
      const { promise, resolve } =
        Promise.withResolvers<
          Awaited<ReturnType<PasswordService['hashPassword']>>
        >();

      try {
        pbkdf2(
          Buffer.from(password, PASSWORD_OPTIONS.passwordEncoding),
          Buffer.from(salt, PASSWORD_OPTIONS.saltEncoding),
          PASSWORD_OPTIONS.iterations,
          PASSWORD_OPTIONS.hashLength,
          PASSWORD_OPTIONS.hashDigest,
          (err, derivedKey) => {
            if (err) {
              resolve(failWith(YError.wrap(err as Error, 'E_PASSWORD_HASH')));
              return;
            }
            resolve(ok(derivedKey.toString(PASSWORD_OPTIONS.hashEncoding)));
          },
        );
      } catch (err) {
        return failWith(YError.wrap(err as Error, 'E_PASSWORD_HASH'));
      }

      return await promise;
    },
  };

  return passwordservice;
}

/* Architecture Note #1.12: Password

A simple, easy configurable, password management service.
*/

export default location(autoService(initPasswordService), import.meta.url);
