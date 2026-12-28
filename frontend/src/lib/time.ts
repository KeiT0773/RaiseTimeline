// 日時の表示（要件定義書 9.「表示」）。日本時間で表示する。

const jst = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function parts(date: Date): Record<string, string> {
  const result: Record<string, string> = {};
  for (const { type, value } of jst.formatToParts(date)) result[type] = value;
  return result;
}

/** 絶対表示 YYYY/MM/DD HH:mm（投稿詳細） */
export function formatAbsolute(iso: string): string {
  const p = parts(new Date(iso));
  return `${p.year}/${p.month}/${p.day} ${p.hour}:${p.minute}`;
}

/** 年月 YYYY年M月（プロフィールの登録日） */
export function formatYearMonth(iso: string): string {
  const p = parts(new Date(iso));
  return `${p.year}年${Number(p.month)}月`;
}

/** 相対表示（一覧）。「たった今」「3分前」「2時間前」、1 日以上前は日付 YYYY/MM/DD */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const seconds = (now.getTime() - date.getTime()) / 1000;
  if (seconds < 60) return 'たった今';
  if (seconds < 60 * 60) return `${Math.floor(seconds / 60)}分前`;
  if (seconds < 24 * 60 * 60) return `${Math.floor(seconds / 3600)}時間前`;
  const p = parts(date);
  return `${p.year}/${p.month}/${p.day}`;
}
