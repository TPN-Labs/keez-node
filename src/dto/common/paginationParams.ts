export interface PaginationParams {
    /** Position of the first record to return, starting at 0. */
    readonly offset?: number;
    /** Number of records to return. Keez returns all of them when this is left out. */
    readonly count?: number;
}

/** List parameters for iterating, where `pageSize` takes the place of `count`. */
export type IterateParams<TParams extends PaginationParams> = Omit<TParams, 'count' | 'offset'> & {
    /** Position of the first record to return, starting at 0. */
    readonly offset?: number;
    /** Number of records to request at a time. Defaults to 100. */
    readonly pageSize?: number;
    /** Not supported: iterating always reads the whole list. Stop the loop to read less. */
    readonly count?: never;
};
