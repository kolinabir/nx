const state = vi.hoisted(() => ({ typescriptResolvable: true }));

vi.mock('../../../utils/installation-directory', async () => {
  const actual = await vi.importActual<
    typeof import('../../../utils/installation-directory')
  >('../../../utils/installation-directory');
  return {
    ...actual,
    resolveFromWorkspace: (path: string) => {
      if (!state.typescriptResolvable) {
        throw new Error('typescript is not installed');
      }
      return actual.resolveFromWorkspace(path);
    },
  };
});

import {
  getRootTsConfigCustomConditions,
  readTsConfigOptions,
} from './typescript';
import { join } from 'path';
import { TempFs } from '../../../internal-testing-utils/temp-fs';

describe('readTsConfigOptions', () => {
  let fs: TempFs;
  beforeEach(() => {
    fs = new TempFs('Workspaces');
  });
  afterEach(() => {
    fs.cleanup();
  });

  it('should handle extending local configs', async () => {
    await fs.createFiles({
      'a.json': JSON.stringify({ extends: './b.json' }),
      'b.json': JSON.stringify({ compilerOptions: { strict: true } }),
    });

    expect(readTsConfigOptions(join(fs.tempDir, 'a.json'))).toEqual({
      configFilePath: undefined,
      strict: true,
    });
  });

  it('should handle extending third-party configs', async () => {
    await fs.createFiles({
      'tsconfig.json': JSON.stringify({
        extends: '@fake-third-party/some-package/tsconfig.json',
      }),
      'node_modules/@fake-third-party/some-package/tsconfig.json':
        JSON.stringify({ compilerOptions: { strict: true } }),
    });

    expect(readTsConfigOptions(join(fs.tempDir, 'tsconfig.json'))).toEqual({
      configFilePath: undefined,
      strict: true,
    });
  });
});

describe('getRootTsConfigCustomConditions', () => {
  let fs: TempFs;
  beforeEach(() => {
    fs = new TempFs('CustomConditions');
  });
  afterEach(() => {
    state.typescriptResolvable = true;
    fs.cleanup();
  });

  it('reads the conditions a root config sets itself without loading TypeScript', async () => {
    await fs.createFiles({
      'tsconfig.base.json': `{
        // comments and trailing commas are valid in a tsconfig
        "compilerOptions": { "customConditions": ["@org/source"], },
      }`,
    });
    state.typescriptResolvable = false;

    expect(getRootTsConfigCustomConditions(fs.tempDir)).toEqual([
      '@org/source',
    ]);
  });

  it('answers with no conditions for a root config that sets none', async () => {
    await fs.createFiles({
      'tsconfig.base.json': JSON.stringify({ compilerOptions: {} }),
    });
    state.typescriptResolvable = false;

    expect(getRootTsConfigCustomConditions(fs.tempDir)).toEqual([]);
  });

  it('asks TypeScript for conditions a root config inherits', async () => {
    await fs.createFiles({
      'tsconfig.base.json': JSON.stringify({ extends: './shared.json' }),
      'shared.json': JSON.stringify({
        compilerOptions: { customConditions: ['inherited'] },
      }),
    });

    expect(getRootTsConfigCustomConditions(fs.tempDir)).toEqual(['inherited']);
  });

  it('falls back to tsconfig.json when there is no tsconfig.base.json', async () => {
    await fs.createFiles({
      'tsconfig.json': JSON.stringify({
        compilerOptions: { customConditions: ['from-tsconfig'] },
      }),
    });

    expect(getRootTsConfigCustomConditions(fs.tempDir)).toEqual([
      'from-tsconfig',
    ]);
  });
});
