import { Path2D } from '@napi-rs/canvas';

// One 24-unit outline per concept. Coordinates also drive the standalone SVGs.
export const glyphs = {
  message: ['メッセージ', 'M6 3.5H18Q22 3.5 22 7.5V13Q22 17 18 17H11L5 21V16.8Q2 16 2 13V7.5Q2 3.5 6 3.5Z M8 11V12 M12 8V12 M16 9.5V12'],
  hash: ['チャンネル', 'M10.5 3 6.5 21 M17.5 3 13.5 21 M4.5 8.5H21 M3 15.5H19.5'],
  mic: ['通話時間', 'M8.5 5.5a3.5 3.5 0 0 1 7 0V11a3.5 3.5 0 0 1-7 0Z M4.5 11a7.5 7.5 0 0 0 15 0 M12 18.5V22 M8.5 22H15.5'],
  calls: ['通話参加回数', 'M3 14V12A9 9 0 0 1 21 12V14 M3 12H6Q8 12 8 14V18Q8 20 6 20H5Q3 20 3 18Z M21 12H18Q16 12 16 14V18Q16 20 18 20H19Q21 20 21 18Z'],
  screen: ['画面共有', 'M7 17H5Q2 17 2 14V6.5Q2 3.5 5 3.5H19Q22 3.5 22 6.5V14Q22 17 19 17H17 M12 17V8L8.5 11.5 M12 8 15.5 11.5 M7 21H17'],
  people: ['メンバー', 'M5.5 7.5a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0 M2 20V19C2 12.5 16 12.5 16 19V20 M16 4.5a3.25 3.25 0 0 1 0 6.5 M18 14.5Q22 15.5 22 20'],
  pulse: ['アクティブ', 'M2 13H6L9 4 14.5 20 17.5 11H22'],
  server: ['サーバー', 'M5 3H19Q21 3 21 5V8Q21 10 19 10H5Q3 10 3 8V5Q3 3 5 3Z M5 14H19Q21 14 21 16V19Q21 21 19 21H5Q3 21 3 19V16Q3 14 5 14Z M7 6.5H8 M7 17.5H8'],
  chart: ['投稿の推移', 'M2.5 18.5 9 12 13 15.5 21.5 6 M15 6H21.5V12.5'],
  ring: ['投稿割合', 'M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 1 1 0-19Z M12 2.5V12H21.5 M12 12 5.2825 18.7175'],
  bars: ['通話の推移', 'M3 20.5H21 M5 16.5V12 M12 16.5V4 M19 16.5V8'],
  list: ['期間別の活動', 'M3 5H5 M3 12H5 M3 19H5 M10 5H21 M10 12H17 M10 19H20'],
  date: ['集計期間', 'M6 5H18Q21 5 21 8V18Q21 21 18 21H6Q3 21 3 18V8Q3 5 6 5Z M8 2.5V7 M16 2.5V7 M3 10.5H21 M8 15.5H11'],
  account: ['アカウント作成', 'M5 7a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0 M2 20C2 12.5 15 12.5 15 20 M15.5 10H22 M18.75 6.75V13.25'],
  join: ['参加', 'M13.5 3H18Q21 3 21 6V18Q21 21 18 21H13.5 M2 12H15 M10.5 7.5 15 12 10.5 16.5'],
  leave: ['退出', 'M10.5 3H6Q3 3 3 6V18Q3 21 6 21H10.5 M9 12H22 M17.5 7.5 22 12 17.5 16.5']
};

const paths = new Map();
export function drawIcon(ctx, key, x, y, size, color) {
  if (!paths.has(key)) paths.set(key, new Path2D(glyphs[key][1]));
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/24,size/24);
  ctx.strokeStyle=color;
  ctx.lineWidth=2;
  ctx.lineJoin=ctx.lineCap='round';
  ctx.stroke(paths.get(key));
  ctx.restore();
}
