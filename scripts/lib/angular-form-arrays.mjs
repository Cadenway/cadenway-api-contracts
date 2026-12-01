import ts from 'typescript';

/**
 * Helper written once into a generated service that has comma-separated query arrays.
 * Angular's HttpClient repeats a query parameter for each item of an array (`a=1&a=2`); a
 * parameter declared `style: form, explode: false` travels as one comma-separated value
 * (`a=1,2`), which is what the gateway parses. An empty array sends no parameter at all, as a
 * cleared filter did before.
 */
const HELPER = `
function joinFormArrays<T extends Record<string, unknown>>(params: T, keys: readonly string[]): T {
  const joined: Record<string, unknown> = { ...params };
  for (const key of keys) {
    const value = joined[key];
    if (Array.isArray(value) && value.length === 0) {
      delete joined[key];
    } else if (Array.isArray(value)) {
      joined[key] = value.join(',');
    }
  }
  return joined as T;
}
`;

/**
 * Lists, per operation id, the query parameters of a dereferenced OpenAPI document that are arrays
 * serialized with `style: form` and `explode: false`.
 *
 * @param {Record<string, unknown>} document - Dereferenced OpenAPI document.
 * @returns {Map<string, string[]>} Parameter names by operation id.
 */
export function formArrayParameters(document) {
  const operations = new Map();
  for (const item of Object.values(document.paths ?? {})) {
    const shared = item.parameters ?? [];
    for (const [method, operation] of Object.entries(item)) {
      if (method === 'parameters' || !operation?.operationId) continue;
      const names = [...shared, ...(operation.parameters ?? [])]
        .filter(
          (parameter) =>
            parameter.in === 'query' &&
            (parameter.style ?? 'form') === 'form' &&
            parameter.explode === false &&
            parameter.schema?.type === 'array',
        )
        .map((parameter) => parameter.name);
      if (names.length > 0) operations.set(operation.operationId, [...new Set(names)]);
    }
  }
  return operations;
}

/**
 * Joins the comma-separated query arrays of the generated Angular methods named in `operations`
 * before they reach HttpClient, and adds the helper once after `filterParams`.
 *
 * @param {string} text - Source of a generated service.
 * @param {string} file - Path of the service, for error messages.
 * @param {Map<string, string[]>} operations - Parameter names by operation id.
 * @returns {string} The rewritten source.
 */
export function rewriteAngularFormArrays(text, file, operations) {
  if (operations.size === 0 || text.includes('function joinFormArrays<')) return text;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const edits = [];
  let helperAt = -1;

  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'filterParams' && node.body) {
      helperAt = node.end;
    }
    if (
      ts.isVariableDeclaration(node) &&
      node.name.getText(source) === 'filteredParams' &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      node.initializer.expression.getText(source) === 'filterParams'
    ) {
      let method = node.parent;
      while (method && !ts.isMethodDeclaration(method)) method = method.parent;
      const names = method && operations.get(method.name.getText(source));
      if (names) {
        const keys = names.map((name) => `'${name}'`).join(', ');
        edits.push({
          start: node.initializer.getStart(source),
          end: node.initializer.getStart(source),
          value: 'joinFormArrays(',
        });
        edits.push({
          start: node.initializer.end,
          end: node.initializer.end,
          value: `, [${keys}])`,
        });
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(source);
  if (edits.length === 0) return text;
  if (helperAt < 0) throw new Error(`${file}: no filterParams helper to join query arrays after`);
  edits.push({ start: helperAt, end: helperAt, value: `\n${HELPER}` });
  return edits
    .sort((left, right) => right.start - left.start)
    .reduce(
      (result, edit) => result.slice(0, edit.start) + edit.value + result.slice(edit.end),
      text,
    );
}
