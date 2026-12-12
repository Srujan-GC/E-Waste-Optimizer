const fs = require('fs');
const path = require('path');

function walk(dir, callback) {
  fs.readdirSync(dir).forEach(file => {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      walk(fullPath, callback);
    } else {
      callback(fullPath);
    }
  });
}

walk('./src', (filePath) => {
  let content = fs.readFileSync(filePath, 'utf8');
  let updated = content
    .replace(/E-Waste Finder/g, 'E-Waste Optimizer')
    .replace(/E waste finder/g, 'E-Waste Optimizer')
    .replace(/ewastefinder\.bengaluru\.in/g, 'ewasteoptimizer.bengaluru.in');
  if (content !== updated) {
    fs.writeFileSync(filePath, updated, 'utf8');
    console.log('Updated:', filePath);
  }
});

const indexHtml = './index.html';
if (fs.existsSync(indexHtml)) {
  let content = fs.readFileSync(indexHtml, 'utf8');
  let updated = content
    .replace(/E-Waste Finder/g, 'E-Waste Optimizer')
    .replace(/E waste finder/g, 'E-Waste Optimizer');
  if (content !== updated) {
    fs.writeFileSync(indexHtml, updated, 'utf8');
    console.log('Updated:', indexHtml);
  }
}
console.log('Brand update completed.');
