// One-time generator for the clearly-placeholder seed images in public/uploads/.
// Run with: node scripts/generate-seed-images.mjs   (needs sharp, a devDependency)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const outDir = path.resolve('public/uploads');
fs.mkdirSync(outDir, { recursive: true });

const svg = ({ w, h, from, to, accent, shapes }) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/>
      <stop offset="1" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  ${shapes}
  <circle cx="${w * 0.82}" cy="${h * 0.22}" r="${h * 0.26}" fill="${accent}" opacity="0.35"/>
  <circle cx="${w * 0.12}" cy="${h * 0.85}" r="${h * 0.3}" fill="${accent}" opacity="0.2"/>
</svg>`;

const images = [
  {
    file: 'hero-sample.webp',
    w: 1600,
    h: 900,
    from: '#0f4c46',
    to: '#115e59',
    accent: '#99f6e4',
    shapes: `
      <rect x="140" y="170" width="620" height="560" rx="36" fill="#ffffff" opacity="0.92"/>
      <rect x="210" y="260" width="360" height="34" rx="17" fill="#0f766e"/>
      <rect x="210" y="330" width="480" height="20" rx="10" fill="#99f6e4"/>
      <rect x="210" y="376" width="420" height="20" rx="10" fill="#ccfbf1"/>
      <rect x="210" y="422" width="450" height="20" rx="10" fill="#ccfbf1"/>
      <rect x="210" y="500" width="230" height="130" rx="20" fill="#f59e0b" opacity="0.85"/>
      <rect x="470" y="500" width="220" height="130" rx="20" fill="#14b8a6" opacity="0.8"/>
      <circle cx="1130" cy="470" r="190" fill="#ffffff" opacity="0.14"/>
      <circle cx="1130" cy="470" r="120" fill="#99f6e4" opacity="0.35"/>
      <rect x="900" y="700" width="460" height="22" rx="11" fill="#ffffff" opacity="0.35"/>`,
  },
  {
    file: 'cover-about.webp',
    w: 1280,
    h: 720,
    from: '#7c2d12',
    to: '#b45309',
    accent: '#fde68a',
    shapes: `
      <circle cx="380" cy="360" r="180" fill="#ffffff" opacity="0.18"/>
      <circle cx="640" cy="360" r="180" fill="#ffffff" opacity="0.18"/>
      <circle cx="900" cy="360" r="180" fill="#ffffff" opacity="0.18"/>
      <rect x="300" y="560" width="680" height="24" rx="12" fill="#ffffff" opacity="0.5"/>`,
  },
  {
    file: 'cover-news.webp',
    w: 1280,
    h: 720,
    from: '#1e3a8a',
    to: '#0f766e',
    accent: '#bfdbfe',
    shapes: `
      <rect x="190" y="170" width="900" height="380" rx="28" fill="#ffffff" opacity="0.94"/>
      <rect x="240" y="220" width="520" height="30" rx="15" fill="#1e3a8a"/>
      <rect x="240" y="285" width="780" height="18" rx="9" fill="#bfdbfe"/>
      <rect x="240" y="327" width="720" height="18" rx="9" fill="#dbeafe"/>
      <rect x="240" y="369" width="760" height="18" rx="9" fill="#dbeafe"/>
      <rect x="240" y="440" width="260" height="70" rx="16" fill="#0f766e"/>`,
  },
  {
    file: 'cover-programs.jpg',
    w: 1280,
    h: 720,
    from: '#134e4a',
    to: '#0e7490',
    accent: '#a5f3fc',
    shapes: `
      <rect x="170" y="160" width="300" height="400" rx="28" fill="#ffffff" opacity="0.9"/>
      <rect x="490" y="220" width="300" height="340" rx="28" fill="#ffffff" opacity="0.75"/>
      <rect x="810" y="160" width="300" height="400" rx="28" fill="#ffffff" opacity="0.9"/>
      <circle cx="320" cy="300" r="70" fill="#0e7490"/>
      <circle cx="640" cy="360" r="70" fill="#14b8a6"/>
      <circle cx="960" cy="300" r="70" fill="#f59e0b"/>`,
  },
  {
    file: 'cover-history.webp',
    w: 1280,
    h: 720,
    from: '#3f3f46',
    to: '#78716c',
    accent: '#fde68a',
    shapes: `
      <rect x="160" y="480" width="960" height="20" rx="10" fill="#ffffff" opacity="0.5"/>
      <circle cx="320" cy="360" r="60" fill="#fde68a"/>
      <circle cx="640" cy="300" r="90" fill="#ffffff" opacity="0.85"/>
      <circle cx="960" cy="360" r="60" fill="#fde68a"/>
      <rect x="280" y="470" width="80" height="14" rx="7" fill="#ffffff"/>
      <rect x="600" y="470" width="80" height="14" rx="7" fill="#ffffff"/>
      <rect x="920" y="470" width="80" height="14" rx="7" fill="#ffffff"/>`,
  },
  {
    file: 'body-sample.webp',
    w: 1280,
    h: 720,
    from: '#0e7490',
    to: '#115e59',
    accent: '#fef3c7',
    shapes: `
      <rect x="150" y="290" width="220" height="220" rx="30" fill="#ffffff" opacity="0.9"/>
      <rect x="390" y="290" width="220" height="220" rx="30" fill="#ffffff" opacity="0.7"/>
      <rect x="630" y="290" width="220" height="220" rx="30" fill="#ffffff" opacity="0.9"/>
      <rect x="870" y="290" width="220" height="220" rx="30" fill="#ffffff" opacity="0.7"/>
      <rect x="190" y="200" width="820" height="26" rx="13" fill="#ffffff" opacity="0.55"/>`,
  },
  {
    file: 'og-default.jpg',
    w: 1200,
    h: 630,
    from: '#0f4c46',
    to: '#115e59',
    accent: '#99f6e4',
    shapes: `
      <rect x="120" y="130" width="560" height="370" rx="30" fill="#ffffff" opacity="0.94"/>
      <rect x="180" y="210" width="330" height="34" rx="17" fill="#0f766e"/>
      <rect x="180" y="280" width="430" height="20" rx="10" fill="#99f6e4"/>
      <rect x="180" y="324" width="380" height="20" rx="10" fill="#ccfbf1"/>
      <rect x="180" y="390" width="220" height="64" rx="16" fill="#f59e0b" opacity="0.9"/>
      <circle cx="890" cy="315" r="170" fill="#ffffff" opacity="0.14"/>
      <circle cx="890" cy="315" r="110" fill="#99f6e4" opacity="0.4"/>`,
  },
];

for (const img of images) {
  const svgBuffer = Buffer.from(svg(img));
  const outPath = path.join(outDir, img.file);
  const pipeline = sharp(svgBuffer).resize(img.w, img.h);
  if (img.file.endsWith('.webp')) await pipeline.webp({ quality: 78 }).toFile(outPath);
  else await pipeline.jpeg({ quality: 80, mozjpeg: true }).toFile(outPath);
  const stat = fs.statSync(outPath);
  console.log(`${img.file}: ${img.w}x${img.h}, ${(stat.size / 1024).toFixed(1)} KB`);
}
