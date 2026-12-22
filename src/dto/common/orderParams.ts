export interface OrderBy<TProperty extends string> {
    readonly property: TProperty;
    /** Defaults to `ASC`. */
    readonly direction?: 'ASC' | 'DESC';
}
