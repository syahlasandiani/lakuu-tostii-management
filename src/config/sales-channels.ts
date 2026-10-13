// Kanal pemasukan dan warnanya di grafik.
// Warna mengikuti merek aslinya: Gojek hijau terang, Grab hijau tua, Shopee oranye.
// Urutan sengaja diatur supaya dua hijau dan oranye tidak tertukar oleh mata buta warna:
// potongan yang bersebelahan selalu berbeda terang-gelapnya.
export const salesChannels = [
  { key: "qris", label: "QRIS", color: "#2a78d6" },
  { key: "cash", label: "Tunai", color: "#5d010c" },
  { key: "goFood", label: "GoFood", color: "#00aa13" },
  { key: "grabFood", label: "GrabFood", color: "#005339" },
  { key: "shopeeFood", label: "ShopeeFood", color: "#ee4d2d" },
] as const;

export type SalesChannelKey = (typeof salesChannels)[number]["key"];
