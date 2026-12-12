import { existsSync, readFileSync } from 'node:fs';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

export default function config(phase) {
  const example = new URL('./private/preview.json', import.meta.url);
  const localPreview = phase === PHASE_DEVELOPMENT_SERVER && existsSync(example);
  return {
    output: 'export',
    images: { unoptimized: true },
    experimental: { cpus: 1 },
    env: { NEXT_PUBLIC_FOLIO_PREVIEW: localPreview ? readFileSync(example, 'utf8') : '' },
  };
}
