// Installs a packed tarball into an empty project and uses it like a consumer:
// CommonJS `require`, ESM `import`, and a type check of both.
// Usage: node scripts/smoke-test-package.mjs <tarball>
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [tarball] = process.argv.slice(2);
if (!tarball) {
    console.error('Usage: node scripts/smoke-test-package.mjs <tarball>');
    process.exit(1);
}

const root = fileURLToPath(new URL('..', import.meta.url));
const nodeTypes = JSON.parse(readFileSync(join(root, 'node_modules/@types/node/package.json'), 'utf8')).version;
const project = mkdtempSync(join(tmpdir(), 'keez-smoke-'));

const run = (command, ...args) => execFileSync(command, args, { cwd: project, stdio: 'inherit' });

const runtimeCheck = `
new KeezApi({ applicationId: 'app', clientEid: 'client', secret: 'secret', live: false });
if (typeof KeezError !== 'function') throw new Error('KeezError is not exported');
`;

const typeCheck = `
import { KeezApi, KeezError, MeasureUnit } from 'keez-invoicing';
import type { InvoiceRequestV2, ItemResponse, KeezConstructor } from 'keez-invoicing';

const options: KeezConstructor = { applicationId: 'app', clientEid: 'client', secret: 'secret', live: false };
const api = new KeezApi(options);
export const item: Promise<ItemResponse> = api.getItemByExternalId('id');
export const create = (invoice: InvoiceRequestV2): Promise<string> => api.createInvoice(invoice);
export const unit: MeasureUnit = MeasureUnit.PIECE;
export const isKeezError = (error: unknown): boolean => error instanceof KeezError;

// Fails if the package resolves to \`any\`.
// @ts-expect-error
new KeezApi({ applicationId: 1, clientEid: 'client', secret: 'secret', live: false });
`;

// index.d.mts lists its exports by hand too. Importing every name that the CommonJS
// declarations export makes a missing one a type error, also for types.
const declarations = readFileSync(join(root, 'dist/types/src/index.d.ts'), 'utf8');
const exportedNames = [...declarations.matchAll(/^export (?:type )?\{([^}]*)\}/gm)].flatMap(([, names]) =>
    names
        .split(',')
        .map(name => name.trim())
        .filter(Boolean)
);
if (!exportedNames.includes('KeezApi') || /^export (?!(?:type )?\{)/m.test(declarations)) {
    throw new Error('Cannot read the exported names from dist/types/src/index.d.ts');
}
const allNamesCheck = `import type { ${exportedNames.join(', ')} } from 'keez-invoicing';\n`;

try {
    const files = {
        'package.json': JSON.stringify({ name: 'keez-smoke', private: true }),
        'require.cjs': `const { KeezApi, KeezError } = require('keez-invoicing');${runtimeCheck}`,
        // The ESM entry point lists its exports by hand, so compare it with the CommonJS one.
        'import.mjs': `import { createRequire } from 'node:module';
import * as esm from 'keez-invoicing';
import { KeezApi, KeezError } from 'keez-invoicing';
${runtimeCheck}
const names = Object.keys(createRequire(import.meta.url)('keez-invoicing'));
const missing = names.filter(name => !(name in esm));
if (missing.length) throw new Error('Not exported by index.mjs: ' + missing.join(', '));
`,
        'consumer.cts': typeCheck,
        'consumer.mts': typeCheck,
        'all-names.mts': allNamesCheck,
        'tsconfig.json': JSON.stringify({
            compilerOptions: {
                module: 'nodenext',
                target: 'es2022',
                strict: true,
                noEmit: true,
                skipLibCheck: false,
                types: ['node'],
            },
            files: ['consumer.cts', 'consumer.mts', 'all-names.mts'],
        }),
    };
    for (const [name, content] of Object.entries(files)) {
        writeFileSync(join(project, name), content);
    }

    run('npm', 'install', '--no-audit', '--no-fund', '--engine-strict', resolve(tarball), `@types/node@${nodeTypes}`);
    run(process.execPath, 'require.cjs');
    run(process.execPath, 'import.mjs');
    run(process.execPath, join(root, 'node_modules/typescript/bin/tsc'), '-p', '.');
    console.log('Package smoke test passed');
} finally {
    rmSync(project, { recursive: true, force: true });
}
