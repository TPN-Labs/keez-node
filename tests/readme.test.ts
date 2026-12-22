import { readFileSync } from 'fs';
import path from 'path';
import ts from 'typescript';
import { MeasureUnit, PaymentType } from '@/index';

const root = path.resolve(__dirname, '..');
const readme = readFileSync(path.join(root, 'README.md'), 'utf8');

interface Snippet {
    readonly fileName: string;
    readonly line: number;
    readonly code: string;
}

/** Every `ts` code block, with the README line of its first line of code. */
const snippets: Snippet[] = [...readme.matchAll(/^```(?:ts|typescript)\n([\s\S]*?)^```/gm)].map(match => {
    const line = readme.slice(0, match.index).split('\n').length + 1;
    return { fileName: path.join(root, `readme-line-${line}.ts`), line, code: match[1] };
});

/** Example values that a snippet may use without declaring them. Everything else has to be imported. */
const context = `
import * as keez from 'keez-invoicing';
declare global {
    const keezApi: keez.KeezApi;
    const invoice: keez.InvoiceRequestV2;
    const partner: keez.Partner;
    const foreignPartner: keez.Partner;
    const item: keez.CreateItemRequest;
}
`;

/**
 * The types ES module users get. They re-export the build output, which can be missing or outdated
 * here, so they are pointed at the source it is built from.
 */
const esmTypes = readFileSync(path.join(root, 'index.d.mts'), 'utf8').replace(/\.\/dist\/types\/src\//g, './src/');

function exportedNames(source: string): string[] {
    return ts
        .createSourceFile('exports.ts', source, ts.ScriptTarget.Latest)
        .statements.filter(ts.isExportDeclaration)
        .flatMap(({ exportClause }) =>
            exportClause && ts.isNamedExports(exportClause) ? exportClause.elements.map(({ name }) => name.text) : []
        )
        .sort();
}

/** Type-checks the snippets as separate modules and returns the errors by README line. */
function typeCheck(sources: readonly Snippet[]): string[] {
    const { config } = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile);
    const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, root);
    const compilerOptions: ts.CompilerOptions = {
        ...options,
        noEmit: true,
        // Allows top-level await, which the snippets use.
        module: ts.ModuleKind.Preserve,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        types: ['node'],
        paths: { ...options.paths, 'keez-invoicing': ['./readme-esm-types.ts'] },
    };

    const contextFile = path.join(root, 'readme-context.ts');
    // `export {}` makes a snippet without imports a module, so that names do not clash between snippets.
    const files = new Map(sources.map(({ fileName, code }) => [fileName, `${code}\nexport {};\n`]));
    files.set(contextFile, context);
    files.set(path.join(root, 'readme-esm-types.ts'), esmTypes);

    const host = ts.createCompilerHost(compilerOptions);
    const { fileExists, readFile, getSourceFile } = host;
    host.fileExists = name => files.has(path.normalize(name)) || fileExists(name);
    host.readFile = name => files.get(path.normalize(name)) ?? readFile(name);
    host.getSourceFile = (name, languageVersion, ...rest) => {
        const source = files.get(path.normalize(name));
        return source === undefined
            ? getSourceFile(name, languageVersion, ...rest)
            : ts.createSourceFile(name, source, languageVersion, true);
    };

    const program = ts.createProgram([...files.keys()], compilerOptions, host);
    const lineOf = new Map(sources.map(({ fileName, line }) => [fileName, line]));

    return ts.getPreEmitDiagnostics(program).map(({ file, start, messageText }) => {
        const message = ts.flattenDiagnosticMessageText(messageText, '\n');
        if (!file) return message;
        const { line } = file.getLineAndCharacterOfPosition(start ?? 0);
        const firstLine = lineOf.get(path.normalize(file.fileName));
        return firstLine === undefined
            ? `${file.fileName}:${line + 1}: ${message}`
            : `README.md:${firstLine + line}: ${message}`;
    });
}

/** Rows of the enum table under the given heading, as `{ NAME: id }`. */
function enumTable(heading: string): Record<string, number> {
    const section = readme.split(`### ${heading}\n`)[1].split(/^#{2,3} /m)[0];
    return Object.fromEntries(
        [...section.matchAll(/^\| `(\d+)` \| `(\w+)` \|/gm)].map(([, id, name]) => [name, Number(id)])
    );
}

function enumMembers(source: Record<string, string | number>): Record<string, number> {
    return Object.fromEntries(
        Object.entries(source).filter((entry): entry is [string, number] => typeof entry[1] === 'number')
    );
}

describe('README', () => {
    it('has only snippets that type-check against the package', () => {
        expect(snippets.length).toBeGreaterThan(0);
        expect(typeCheck(snippets)).toEqual([]);
    }, 60_000);

    it('reports a snippet with a status Keez does not use', () => {
        const code = `await keezApi.getAllInvoices({\n    status: 'VALIDATED',\n});\n`;
        const errors = typeCheck([{ fileName: path.join(root, 'readme-line-10.ts'), line: 10, code }]);

        expect(errors).toEqual([expect.stringMatching(/^README\.md:11: Type '"VALIDATED"' is not assignable/)]);
    }, 60_000);

    // The snippets are checked against the ES module types, so this covers `require` users too.
    it('has the same exports in the ES module types as in the source', () => {
        const names = exportedNames(readFileSync(path.join(root, 'src/index.ts'), 'utf8'));

        expect(names).toContain('KeezApi');
        expect(exportedNames(esmTypes)).toEqual(names);
    });

    // `countyCode` is a plain string, so the type check cannot find a wrong format.
    it('writes county codes as ISO 3166-2 codes', () => {
        const codes = [...readme.matchAll(/countyCode: '([^']*)'/g)].map(([, code]) => code);

        expect(codes.length).toBeGreaterThan(0);
        expect(codes.filter(code => !/^RO-[A-Z]{1,2}$/.test(code))).toEqual([]);
    });

    it.each([
        ['PaymentType Enum', PaymentType],
        ['MeasureUnit Enum', MeasureUnit],
    ])('lists every member of the %s', (heading, source) => {
        expect(enumTable(heading)).toEqual(enumMembers(source));
    });
});
