// Shopify gives the prefecture as a name in the store's language ("Tōkyō", "東京都") or as a code ("JP-13").
// Kiten wants the Japanese name. This turns any of them into it, or null.
const TABLE: [string, string][] = [
  ["北海道", "Hokkaido"], ["青森県", "Aomori"], ["岩手県", "Iwate"], ["宮城県", "Miyagi"], ["秋田県", "Akita"], ["山形県", "Yamagata"], ["福島県", "Fukushima"],
  ["茨城県", "Ibaraki"], ["栃木県", "Tochigi"], ["群馬県", "Gunma"], ["埼玉県", "Saitama"], ["千葉県", "Chiba"], ["東京都", "Tokyo"], ["神奈川県", "Kanagawa"],
  ["新潟県", "Niigata"], ["富山県", "Toyama"], ["石川県", "Ishikawa"], ["福井県", "Fukui"], ["山梨県", "Yamanashi"], ["長野県", "Nagano"], ["岐阜県", "Gifu"],
  ["静岡県", "Shizuoka"], ["愛知県", "Aichi"], ["三重県", "Mie"], ["滋賀県", "Shiga"], ["京都府", "Kyoto"], ["大阪府", "Osaka"], ["兵庫県", "Hyogo"],
  ["奈良県", "Nara"], ["和歌山県", "Wakayama"], ["鳥取県", "Tottori"], ["島根県", "Shimane"], ["岡山県", "Okayama"], ["広島県", "Hiroshima"], ["山口県", "Yamaguchi"],
  ["徳島県", "Tokushima"], ["香川県", "Kagawa"], ["愛媛県", "Ehime"], ["高知県", "Kochi"], ["福岡県", "Fukuoka"], ["佐賀県", "Saga"], ["長崎県", "Nagasaki"],
  ["熊本県", "Kumamoto"], ["大分県", "Oita"], ["宮崎県", "Miyazaki"], ["鹿児島県", "Kagoshima"], ["沖縄県", "Okinawa"],
];
export const PREFECTURES: readonly string[] = TABLE.map((t) => t[0]);

const plain = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[\s-]+/g, "").replace(/(prefecture|metropolis|ken|fu)$/, "");

const byEnglish = new Map(TABLE.map(([ja, en]) => [plain(en), ja]));
byEnglish.set("tokyoto", "東京都"); // "Tokyo-to": the trailing "to" is not stripped by plain()

export function resolvePrefecture(province: string | null | undefined, code: string | null | undefined): string | null {
  const c = /^(?:JP-?)?(\d{1,2})$/i.exec((code ?? "").trim());
  if (c) {
    const n = Number(c[1]);
    if (n >= 1 && n <= 47) return TABLE[n - 1]![0];
  }
  const p = (province ?? "").normalize("NFKC").trim();
  if (!p) return null;
  const exact = PREFECTURES.find((x) => x === p);
  if (exact) return exact;
  const short = PREFECTURES.find((x) => x !== "北海道" && x.slice(0, -1) === p);
  if (short) return short;
  return byEnglish.get(plain(p)) ?? null;
}
