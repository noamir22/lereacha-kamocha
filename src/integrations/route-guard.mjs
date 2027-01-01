// Astro integration: runs the route-collision / reserved-name guard before every build and dev start.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkContent } from '../../scripts/check-content.mjs';

export function routeGuard() {
  return {
    name: 'route-guard',
    hooks: {
      'astro:config:setup': ({ config, logger }) => {
        const projectRoot = fileURLToPath(config.root);
        const result = checkContent({ projectRoot });
        if (!result.ok) {
          const message = [
            '',
            'בדיקת התוכן נכשלה — Build stopped by route guard:',
            '',
            ...result.errors.flatMap((e) => [e, '']),
            `route-guard: ${result.errors.length} content problem(s) found. Fix the files listed above and run again.`,
            '',
          ].join('\n');
          // Write straight to stderr and exit 1: a thrown error here aborts Astro's teardown on
          // Windows (libuv assertion) after the message, while this stays clean and deterministic.
          fs.writeSync(2, message);
          process.exit(1);
        }
        logger.info(`route-guard: ${result.files.length} content files checked, no collisions or reserved names.`);
      },
    },
  };
}
