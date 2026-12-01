import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { execSync } from 'node:child_process';

function commit(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
}

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    base: './',
    define: {
      __BUILD_COMMIT__: JSON.stringify(process.env.RACKSIDE_COMMIT || commit()),
      __BUILD_TARGET__: JSON.stringify(artifact ? 'artifact' : 'hosted'),
    },
    build: artifact
      ? {
          outDir: 'dist-artifact',
          emptyOutDir: true,
          assetsInlineLimit: 100_000_000,
          cssCodeSplit: false,
          copyPublicDir: false,
        }
      : {
          outDir: 'dist',
          emptyOutDir: true,
          assetsInlineLimit: 4096,
        },
    plugins: artifact
      ? [
          {
            name: 'rackside-artifact-html',
            transformIndexHtml(html: string) {
              // the single file must not reference anything outside itself
              return html
                .replace(/\s*<link rel="manifest"[^>]*>/, '')
                .replace(/\s*<link rel="icon"[^>]*>/, '')
                .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '');
            },
          },
          viteSingleFile({ removeViteModuleLoader: true }),
        ]
      : [],
    test: {
      include: ['tests/**/*.test.ts'],
      testTimeout: 60_000,
    },
  };
});
