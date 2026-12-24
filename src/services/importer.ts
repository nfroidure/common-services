import {
  autoService,
  singleton,
  location,
  type ServiceProperties,
} from 'knifecycle/util.js';
import { printStackTrace, YError } from 'yerror';
import { noop } from '../libs/utils.js';
import { type LogService } from './log.js';
import { failWith, ok, type Result } from 'zresult';

export interface ImporterErrorRegistry {
  /**
   * Thrown when a dynamic import fails at runtime.
   * @param path The module path that failed to import.
   */
  E_RUNTIME_IMPORT_FAILURE: [path: string];
}
declare module 'yerror' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface YErrorRegistry extends ImporterErrorRegistry {}
}

export type ImporterService<M> = (
  path: string,
) => Promise<Result<M, YError<'E_RUNTIME_IMPORT_FAILURE'>>>;

/**
 * Allow to import ES modules.
 * @param  {string} path
 * The module path
 * @return {Promise<Object>}
 * A promise of an imported module.
 */
async function initImporter<M>({
  log = noop,
}: {
  log: LogService;
}): Promise<ImporterService<M>> {
  const importer = async (path: string) => {
    log('debug', `🛂 - Dynamic import of "${path}".`);
    try {
      return ok(await import(path));
    } catch (err) {
      log('debug', `⚠️ - Got a runtime import error for "${path}" !`);
      log('debug-stack', printStackTrace(err as Error));
      return failWith(
        YError.wrap(err as Error, 'E_RUNTIME_IMPORT_FAILURE', [path]),
      );
    }
  };

  log('debug', '🛂 - Initializing the importer!');

  return importer;
}

/* Architecture Note #1.6: Importer

The `importer` service is just proxying [`import`
](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Operators/import)
 in a simply mockable manner.
*/
export default location(
  singleton(autoService(initImporter)),
  import.meta.url,
) as unknown as ServiceProperties & typeof initImporter;
