// Regenerate manually only when changing the source artwork. Commit the two
// rendered PNGs so differing system fonts do not change the offline cache.
import sharp from 'sharp';
for (const size of [192,512]) await sharp('assets/icon.svg',{density:1024}).resize(size).png().toFile('assets/icon-'+size+'.png');
