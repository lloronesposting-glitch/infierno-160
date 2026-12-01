const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const distHtml = path.join(rootDir, 'dist', 'index.html');
const rootHtml = path.join(rootDir, 'INFERNO_160.html');
const releaseDir = path.join(rootDir, 'release');
const releaseHtml = path.join(releaseDir, 'INFERNO_160.html');
const releaseZip = path.join(releaseDir, 'INFERNO_160_HTML.zip');

if (!fs.existsSync(distHtml)) {
  console.error('dist/index.html does not exist. Run "vite build" first.');
  process.exit(1);
}

if (!fs.existsSync(releaseDir)) {
  fs.mkdirSync(releaseDir, { recursive: true });
}

// 1. Copy to root workspace INFERNO_160.html
fs.copyFileSync(distHtml, rootHtml);
console.log('✓ Created root standalone game: INFERNO_160.html (' + Math.round(fs.statSync(rootHtml).size / 1024) + ' KB)');

// 2. Copy to release/INFERNO_160.html
fs.copyFileSync(distHtml, releaseHtml);
console.log('✓ Created release copy: release/INFERNO_160.html');

// 3. Create zip distribution for release
try {
  execSync(
    `python3 -c "import zipfile; z = zipfile.ZipFile(r'${releaseZip}', 'w', zipfile.ZIP_DEFLATED); z.write(r'${releaseHtml}', 'INFERNO_160.html')"`,
    { stdio: 'inherit' }
  );
  console.log('✓ Created release ZIP: release/INFERNO_160_HTML.zip (' + Math.round(fs.statSync(releaseZip).size / 1024) + ' KB)');
} catch (e) {
  console.warn('Note: python3 zip creation skipped or failed:', e.message);
}
