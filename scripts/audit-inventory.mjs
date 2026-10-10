import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();

function walk(dir, filter) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      results = results.concat(walk(fullPath, filter));
    } else if (!filter || filter(fullPath)) {
      results.push(fullPath);
    }
  }
  return results;
}

// 1. Pages
const pageFiles = walk(path.join(rootDir, 'app'), (f) => f.endsWith('page.tsx'));
const layoutFiles = walk(path.join(rootDir, 'app'), (f) => f.endsWith('layout.tsx'));

const pagesInfo = pageFiles.map((file) => {
  const relPath = path.relative(rootDir, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n').length;
  const isClient = content.includes("'use client'") || content.includes('"use client"');
  
  // Rota calculada
  let route = relPath
    .replace(/^app\/?/, '/')
    .replace(/\(app\)\/?/, '')
    .replace(/\/page\.tsx$/, '')
    .replace(/^\/\//, '/');
  if (route === '') route = '/';

  // Importações de serviços
  const serviceImports = [];
  const serviceRegex = /from\s+['"]@\/lib\/services\/([^'"]+)['"]/g;
  let match;
  while ((match = serviceRegex.exec(content)) !== null) {
    serviceImports.push(match[1]);
  }
  const relServiceRegex = /from\s+['"](?:\.\.\/)+lib\/services\/([^'"]+)['"]/g;
  while ((match = relServiceRegex.exec(content)) !== null) {
    serviceImports.push(match[1]);
  }

  // Importações de componentes de design system
  const hasDesignSystem = content.includes('@/components/design-system') || content.includes('components/design-system');
  
  // Termos de pendência / em breve
  const hasEmBreve = /em breve|em desenvolvimento|não implementado/i.test(content);

  return {
    relPath,
    route,
    lines,
    isClient,
    services: Array.from(new Set(serviceImports)),
    hasDesignSystem,
    hasEmBreve,
  };
});

// 2. Serviços
const serviceFiles = walk(path.join(rootDir, 'lib', 'services'), (f) => f.endsWith('.ts') && !f.includes('__tests__'));
const servicesInfo = serviceFiles.map((file) => {
  const relPath = path.relative(rootDir, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n').length;
  
  // Métodos exportados
  const exports = [];
  const exportRegex = /export\s+(?:async\s+)?(?:function|const|class)\s+([a-zA-Z0-9_$]+)/g;
  let match;
  while ((match = exportRegex.exec(content)) !== null) {
    exports.push(match[1]);
  }

  return {
    relPath,
    name: path.basename(file, '.ts'),
    lines,
    exports,
  };
});

// 3. Componentes
const componentFiles = walk(path.join(rootDir, 'components'), (f) => f.endsWith('.tsx') || f.endsWith('.ts'));
const componentsByFolder = {};
for (const file of componentFiles) {
  const relPath = path.relative(rootDir, file).replace(/\\/g, '/');
  const folder = path.dirname(relPath);
  if (!componentsByFolder[folder]) componentsByFolder[folder] = [];
  componentsByFolder[folder].push({
    file: path.basename(file),
    lines: fs.readFileSync(file, 'utf8').split('\n').length,
  });
}

// 4. Testes
const testFiles = walk(path.join(rootDir, 'lib'), (f) => f.includes('.test.ts'));
const testsInfo = testFiles.map((file) => {
  const relPath = path.relative(rootDir, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');
  const testCount = (content.match(/(?:it|test)\s*\(/g) || []).length;
  const suiteCount = (content.match(/describe\s*\(/g) || []).length;
  return {
    relPath,
    testCount,
    suiteCount,
  };
});

const report = {
  summary: {
    totalPages: pagesInfo.length,
    totalLayouts: layoutFiles.length,
    totalServices: servicesInfo.length,
    totalComponents: componentFiles.length,
    totalTestFiles: testsInfo.length,
    totalTestsApprox: testsInfo.reduce((acc, t) => acc + t.testCount, 0),
  },
  pages: pagesInfo,
  services: servicesInfo,
  componentsByFolder,
  tests: testsInfo,
};

fs.writeFileSync(path.join(rootDir, 'docs', 'auditoria', 'inventario_bruto.json'), JSON.stringify(report, null, 2));
console.log('Inventário gerado com sucesso!');
console.log(JSON.stringify(report.summary, null, 2));
