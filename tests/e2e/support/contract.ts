import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { sanitize } from './sanitize';
import { shapeOf } from './shape';

const FIXTURES = join(__dirname, '../../fixtures/staging');
const isRecording = process.env.KEEZ_E2E_RECORD === '1';

/**
 * Fails when the fields or types of a staging response differ from the recorded fixture. Values are not compared, and
 * so never appear in the CI log. With KEEZ_E2E_RECORD=1 it writes the fixture instead.
 */
export function expectRecordedShape(name: string, response: unknown, sentValues: ReadonlyMap<string, string>): void {
    const file = join(FIXTURES, `${name}.json`);
    if (isRecording) {
        const recorded = sanitize(response as Parameters<typeof sanitize>[0], sentValues);
        mkdirSync(FIXTURES, { recursive: true });
        writeFileSync(file, `${JSON.stringify(recorded, null, 4)}\n`);
        return;
    }
    if (!existsSync(file)) {
        throw new Error(`tests/fixtures/staging/${name}.json is missing: run "npm run test:e2e:record" and commit it`);
    }
    expect(shapeOf(response)).toEqual(shapeOf(JSON.parse(readFileSync(file, 'utf8'))));
}
