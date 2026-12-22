export type Shape = string | { [field: string]: Shape };

/**
 * Describes the fields and types of a JSON value without its values, e.g. `{ 'id': 'number' }`.
 * All the elements of an array are described as one, and a field that only some of them have ends in `?`.
 */
export function shapeOf(value: unknown): Shape {
    if (value === null) {
        return 'null';
    }
    if (Array.isArray(value)) {
        return { '[]': value.length ? mergeShapes(value.map(shapeOf)) : 'empty' };
    }
    if (typeof value === 'object') {
        return Object.fromEntries(Object.entries(value as object).map(([field, child]) => [field, shapeOf(child)]));
    }
    return typeof value;
}

function mergeShapes(shapes: Shape[]): Shape {
    const objects = shapes.filter(shape => typeof shape === 'object');
    if (objects.length !== shapes.length) {
        return [...new Set(shapes.map(shape => (typeof shape === 'object' ? 'object' : shape)))].sort().join(' | ');
    }
    const fields = [...new Set(objects.flatMap(shape => Object.keys(shape)))];
    return Object.fromEntries(
        fields.map(field => {
            const present = objects.filter(shape => field in shape).map(shape => shape[field]);
            return [present.length < objects.length ? `${field}?` : field, mergeShapes(present)];
        })
    );
}
