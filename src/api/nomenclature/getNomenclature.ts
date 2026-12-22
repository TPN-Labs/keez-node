import { findListProblem } from '@/helpers/findListProblem';
import { SendRequest } from '@/http/keezTransport';

/** Nomenclatures are the same for every client. `name` completes "Failed to get ...". */
export async function getNomenclature<T>(
    send: SendRequest,
    path: readonly string[],
    name: string,
    operation: string
): Promise<T[]> {
    const response = await send<T[]>({
        method: 'get',
        path,
        isShared: true,
        operation,
        failure: `Failed to get ${name}`,
        logPrefix: `Error getting ${name}`,
        findProblem: ({ data }) => findListProblem(data, 'a list'),
    });
    return response.data;
}
