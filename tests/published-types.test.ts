import { execFileSync } from 'child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import ts from 'typescript';

const ROOT = resolve(__dirname, '..');
const PROPERTY_DOES_NOT_EXIST = 2339;

// Builds the declarations and installs them in an empty project, to check what consumers of the package see.
describe('Published typings', () => {
    let project: string;
    let packageDir: string;

    function createProgram(fileName: string, source: string): ts.Program {
        const file = join(project, fileName);
        const options: ts.CompilerOptions = {
            target: ts.ScriptTarget.ES2022,
            module: ts.ModuleKind.NodeNext,
            moduleResolution: ts.ModuleResolutionKind.NodeNext,
            strict: true,
            noEmit: true,
            types: ['node'],
            typeRoots: [join(ROOT, 'node_modules/@types')],
        };
        const host = ts.createCompilerHost(options);
        const { fileExists, readFile, getSourceFile } = host;
        host.fileExists = name => name === file || fileExists(name);
        host.readFile = name => (name === file ? source : readFile(name));
        host.getSourceFile = (name, languageVersion, ...rest) =>
            name === file
                ? ts.createSourceFile(name, source, languageVersion, true)
                : getSourceFile(name, languageVersion, ...rest);
        return ts.createProgram([file], options, host);
    }

    function typeCheck(fileName: string, source: string) {
        return ts.getPreEmitDiagnostics(createProgram(fileName, source)).map(({ code, messageText }) => ({
            code,
            message: ts.flattenDiagnosticMessageText(messageText, '\n'),
        }));
    }

    /** Lists the methods of an exported class, one entry per overload, as `name(first parameter type)`. */
    function listMethods(className: string) {
        const source = `import { ${className} } from 'keez-invoicing'; export declare const target: ${className};`;
        const program = createProgram('methods.mts', source);
        const checker = program.getTypeChecker();
        const module = checker.getSymbolAtLocation(program.getSourceFile(join(project, 'methods.mts'))!)!;
        const target = checker.getTypeOfSymbol(checker.getExportsOfModule(module)[0]);
        return checker.getPropertiesOfType(target).flatMap(property =>
            checker
                .getTypeOfSymbol(property)
                .getCallSignatures()
                .map(signature => {
                    const [parameter] = signature.getParameters();
                    const type = parameter && checker.typeToString(checker.getTypeOfSymbol(parameter));
                    return {
                        name: `${property.name}(${type ?? ''})`,
                        isDeprecated: signature.getJsDocTags().some(tag => tag.name === 'deprecated'),
                    };
                })
        );
    }

    beforeAll(() => {
        project = realpathSync(mkdtempSync(join(tmpdir(), 'keez-types-')));
        packageDir = join(project, 'node_modules/keez-invoicing');
        mkdirSync(packageDir, { recursive: true });
        symlinkSync(join(ROOT, 'node_modules/axios'), join(project, 'node_modules/axios'), 'junction');
        for (const file of ['package.json', 'index.mjs', 'index.d.mts']) {
            cpSync(join(ROOT, file), join(packageDir, file));
        }
        // The same steps as `npm run build`, but writing to the project instead of `dist`.
        // The paths are relative, because tsc-alias does not support absolute ones.
        const config = join(project, 'tsconfig.json');
        writeFileSync(
            config,
            JSON.stringify({
                extends: join(ROOT, 'tsconfig.build.json'),
                compilerOptions: {
                    outDir: './node_modules/keez-invoicing/dist',
                    declarationDir: './node_modules/keez-invoicing/dist/types',
                },
            })
        );
        for (const script of ['typescript/bin/tsc', 'tsc-alias/dist/bin/index.js']) {
            execFileSync(process.execPath, [join(ROOT, 'node_modules', script), '-p', config]);
        }
    }, 120_000);

    afterAll(() => rmSync(project, { recursive: true, force: true }));

    it.each(['consumer.mts', 'consumer.cts'])(
        'hides the internal methods (%s)',
        fileName => {
            const diagnostics = typeCheck(
                fileName,
                `import { KeezApi } from 'keez-invoicing';
            export const read = (api: KeezApi) => [api.ensureValidToken, api.getCommonParams];`
            );

            // "Does not exist" rather than "is private": the names themselves must not be published
            expect(diagnostics.map(({ code }) => code)).toEqual([PROPERTY_DOES_NOT_EXIST, PROPERTY_DOES_NOT_EXIST]);
            const declarations = readFileSync(join(packageDir, 'dist/types/src/keezApi.d.ts'), 'utf8');
            expect(declarations).not.toMatch(/ensureValidToken|getCommonParams/);
        },
        60_000
    );

    it.each(['consumer.mts', 'consumer.cts'])(
        'names the sub-client types (%s)',
        fileName => {
            const diagnostics = typeCheck(
                fileName,
                `import { KeezApi } from 'keez-invoicing';
            import type { InvoiceClient, ItemClient, NomenclatureClient } from 'keez-invoicing';
            export const invoices = (api: KeezApi): InvoiceClient => api.invoices;
            export const items = (api: KeezApi): ItemClient => api.items;
            export const nomenclature = (api: KeezApi): NomenclatureClient => api.nomenclature;`
            );

            expect(diagnostics).toEqual([]);
        },
        60_000
    );

    it.each(['consumer.mts', 'consumer.cts'])(
        'does not offer the sub-clients as values (%s)',
        fileName => {
            const diagnostics = typeCheck(
                fileName,
                `import { InvoiceClient, ItemClient, NomenclatureClient } from 'keez-invoicing';
            export const values = [InvoiceClient, ItemClient, NomenclatureClient];`
            );

            const exportedAsType = 1362;
            expect(diagnostics.map(({ code }) => code)).toEqual([exportedAsType, exportedAsType, exportedAsType]);
        },
        60_000
    );

    it('deprecates every flat method in favour of the sub-clients', () => {
        const supported = listMethods('KeezApi').filter(({ isDeprecated }) => !isDeprecated);

        expect(supported.map(({ name }) => name)).toEqual(['getBaseDomain()', 'setLive(boolean)']);
    }, 60_000);

    it('deprecates only the v1 invoice format on the sub-clients', () => {
        const methods = ['InvoiceClient', 'ItemClient', 'NomenclatureClient'].flatMap(listMethods);
        const deprecated = methods.filter(({ isDeprecated }) => isDeprecated);

        expect(deprecated.map(({ name }) => name)).toEqual(['create(InvoiceRequest)']);
    }, 60_000);
});
