// convert-to-webp.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const INPUT_DIR = './tmp-activity-jpg';
const OUTPUT_DIR = './tmp-activity-webp';

await fs.mkdir(OUTPUT_DIR, { recursive: true });
const files = await fs.readdir(INPUT_DIR);

for (const file of files) {
    if (!/\.(jpe?g|png)$/i.test(file)) continue;
    const inPath = path.join(INPUT_DIR, file);
    const outName = file.replace(/\.(jpe?g|png)$/i, '.webp');
    const outPath = path.join(OUTPUT_DIR, outName);

    await sharp(inPath)
        .resize({ width: 840, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toFile(outPath);

    console.log(`Converted: ${file} -> ${outName}`);
}