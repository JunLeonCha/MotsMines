import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import ts from 'typescript';
const root = resolve(import.meta.dirname, '..');
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : [],
  );
}
const problems = [];
function checkComponentFiles(source, name) {
  const componentNames = new Set();
  for (const statement of source.statements) {
    if (
      ts.isImportDeclaration(statement) &&
      statement.moduleSpecifier.text === '@angular/core' &&
      statement.importClause?.namedBindings &&
      ts.isNamedImports(statement.importClause.namedBindings)
    ) {
      for (const binding of statement.importClause.namedBindings.elements) {
        if ((binding.propertyName ?? binding.name).text === 'Component')
          componentNames.add(binding.name.text);
      }
    }
  }
  function visit(node) {
    if (
      ts.isDecorator(node) &&
      ts.isCallExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      componentNames.has(node.expression.expression.text)
    ) {
      const metadata = node.expression.arguments[0];
      if (metadata && ts.isObjectLiteralExpression(metadata)) {
        const properties = new Set(
          metadata.properties
            .filter(ts.isPropertyAssignment)
            .map((property) => property.name.getText(source).replace(/^['"]|['"]$/g, '')),
        );
        if (properties.has('template') || properties.has('styles'))
          problems.push(
            name + ' embeds HTML or CSS in TypeScript; use external .html and .css files',
          );
        if (!properties.has('templateUrl'))
          problems.push(name + ' must declare templateUrl for its external .html template');
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
for (const file of [
  ...files(join(root, 'apps/game-server/src')),
  ...files(join(root, 'packages/shared/src')),
  ...files(join(root, 'apps/web/src')),
]) {
  const name = relative(root, file).replaceAll('\\', '/');
  const content = readFileSync(file, 'utf8');
  checkComponentFiles(ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true), name);
  const imports = ts.preProcessFile(content).importedFiles;
  for (const imp of imports) {
    const mod = imp.fileName;
    const target = mod.startsWith('.')
      ? relative(root, resolve(file, '..', mod)).replaceAll('\\', '/')
      : mod;
    if (
      name.includes('/domain/') &&
      (!mod.startsWith('.') ||
        target.includes('/application/') ||
        target.includes('/infrastructure/'))
    )
      problems.push(name + ' domain depends on ' + target);
    if (
      name.includes('/application/') &&
      (target.includes('/infrastructure/') || !mod.startsWith('.'))
    )
      problems.push(name + ' application depends on ' + target);
    if (
      name.startsWith('packages/shared/') &&
      (!mod.startsWith('.') || !target.startsWith('packages/shared/'))
    )
      problems.push(name + ' shared depends on ' + target);
    if (
      name.startsWith('apps/web/') &&
      (target.includes('game-server') || target.startsWith('data/'))
    )
      problems.push(name + ' web exposes ' + target);
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(
  'Architecture vérifiée : domaine et contrats indépendants, application vers domaine, lexique réservé au serveur, HTML et CSS séparés du TypeScript.',
);
