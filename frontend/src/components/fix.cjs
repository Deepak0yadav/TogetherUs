const fs = require('fs');
let content = fs.readFileSync('c:/WEBDEV/TogetherUs/frontend/src/components/PixelNavBar.jsx', 'utf8');

// remove uppercase from linkClass
content = content.replace(/uppercase/g, 'font-semibold');

// Replace brandTextStyle fontSize overrides
content = content.replace(/brandTextStyle: \{ fontSize: \"[0-9]+px\"[^}]*\},/g, 'brandTextStyle: undefined,');

// Replace linkStyle and buttonStyle fontSize overrides
content = content.replace(/linkStyle: \{ fontSize: \"[0-9]+px\" \},/g, 'linkStyle: undefined,');
content = content.replace(/buttonStyle: \{ fontSize: \"[0-9]+px\" \},/g, 'buttonStyle: undefined,');

// Increase text classes that are too small
content = content.replace(/text-\[8px\]/g, 'text-xs');
content = content.replace(/text-\[9px\]/g, 'text-sm');
content = content.replace(/text-\[10px\]/g, 'text-base');
content = content.replace(/text-\[11px\]/g, 'text-lg');
content = content.replace(/text-\[12px\]/g, 'text-xl');

// Increase specific small fonts in linkStyle/brandTextStyle/etc. if they appear elsewhere
content = content.replace(/text-xs sm:text-xs/g, 'text-base sm:text-lg');
content = content.replace(/brandTextClass: \"text-\[10px\] sm:text-xs md:text-sm\"/g, 'brandTextClass: \"text-lg sm:text-xl md:text-2xl font-bold\"');
content = content.replace(/text-xs sm:text-sm md:text-base/g, 'text-lg sm:text-xl md:text-2xl font-bold');

fs.writeFileSync('c:/WEBDEV/TogetherUs/frontend/src/components/PixelNavBar.jsx', content);
console.log('Done!');
