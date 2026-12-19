import { GlobalFonts } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';

// Private aliases keep system-installed versions out of the primary font stack.
for (const family of ['Inter', 'NotoSansJP']) {
  for (const style of ['Regular', 'Bold']) {
    const path = fileURLToPath(new URL(`../assets/fonts/${family}-${style}.ttf`, import.meta.url));
    if (!GlobalFonts.registerFromPath(path, 'Flusta' + family + style)) {
      throw new Error(`フォントを読み込めませんでした: ${path}`);
    }
  }
}

export function font(size, bold=false) {
  const style=bold?'Bold':'Regular';
  return `${bold?'bold ':''}${size}px "FlustaInter${style}", "FlustaNotoSansJP${style}"`;
}
