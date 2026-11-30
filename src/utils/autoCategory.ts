import MlkitOcr from "rn-mlkit-ocr";
import type { CategoryKey } from "../data/mockScreenshots";
import { normalizeToEnglish } from "./languageBridge";
import { promptModelDownload } from "./downloadManager";
import { resolveFileUri } from "./assetUri";

export type AutoCategoryKey = Exclude<CategoryKey, "new">;

// Fiyat regex — para birimi + rakam veya rakam + para birimi
const PRICE_REGEX =
  /(₺|tl|try|\$|usd|€|eur|¥|£|kr|chf|cad|aud|rub|inr|brl|mxn|sgd|hkd|nok|sek|dkk|pln|czk|ron|hrk)\s?\d+[\d.,]*|\d+[\d.,]*\s?(₺|tl|try|\$|usd|€|eur|¥|£|kr|chf|cad|aud|rub|inr|brl|mxn|sgd|hkd|nok|sek|dkk|pln|czk|ron|hrk)/i;

// ─── Ağırlıklı keyword sistemi ───────────────────────────────────────────────
// weight: 3 = çok güçlü sinyal (uygulama adı / kesin terim)
//         2 = güçlü sinyal
//         1 = zayıf sinyal

type WeightedKeyword = { word: string; weight: number };

const RAW: Record<AutoCategoryKey, WeightedKeyword[]> = {

  // ════════════════════════════════════════════════════════════════════════════
  shopping: [
    // ── TR Marketplace & Mağazalar ──
    { word: "trendyol", weight: 3 },
    { word: "hepsiburada", weight: 3 },
    { word: "n11", weight: 3 },
    { word: "gittigidiyor", weight: 3 },
    { word: "ciceksepeti", weight: 3 },
    { word: "morhipo", weight: 3 },
    { word: "boyner", weight: 3 },
    { word: "lcwaikiki", weight: 3 },
    { word: "koton", weight: 3 },
    { word: "defacto", weight: 3 },
    { word: "flo", weight: 3 },
    { word: "ipekyol", weight: 3 },
    { word: "mavi", weight: 3 },
    { word: "vakko", weight: 3 },
    { word: "beymen", weight: 3 },
    { word: "bimeks", weight: 3 },
    { word: "mediamarkt", weight: 3 },
    { word: "teknosa", weight: 3 },
    { word: "vatan", weight: 3 },
    { word: "a101", weight: 3 },
    { word: "bim", weight: 3 },
    { word: "migros", weight: 3 },
    { word: "carrefour", weight: 3 },
    { word: "metro", weight: 2 },
    { word: "sok market", weight: 3 },
    { word: "getir", weight: 3 },
    { word: "yemeksepeti", weight: 3 },
    { word: "temu", weight: 3 },
    { word: "dolap", weight: 3 },
    { word: "letgo", weight: 3 },
    { word: "sahibinden", weight: 3 },
    // ── Global Marketplace ──
    { word: "amazon", weight: 3 },
    { word: "aliexpress", weight: 3 },
    { word: "ebay", weight: 3 },
    { word: "etsy", weight: 3 },
    { word: "shein", weight: 3 },
    { word: "shopify", weight: 3 },
    { word: "walmart", weight: 3 },
    { word: "target", weight: 3 },
    { word: "bestbuy", weight: 3 },
    { word: "asos", weight: 3 },
    { word: "zalando", weight: 3 },
    { word: "farfetch", weight: 3 },
    { word: "myntra", weight: 3 },
    { word: "flipkart", weight: 3 },
    { word: "jd.com", weight: 3 },
    { word: "taobao", weight: 3 },
    { word: "wish", weight: 3 },
    { word: "noon", weight: 3 },
    // ── Moda & Giyim ──
    { word: "zara", weight: 3 },
    { word: "mango", weight: 3 },
    { word: "pull&bear", weight: 3 },
    { word: "bershka", weight: 3 },
    { word: "stradivarius", weight: 3 },
    { word: "massimo dutti", weight: 3 },
    { word: "h&m", weight: 3 },
    { word: "uniqlo", weight: 3 },
    { word: "gap", weight: 3 },
    { word: "forever21", weight: 3 },
    { word: "nike", weight: 3 },
    { word: "adidas", weight: 3 },
    { word: "puma", weight: 3 },
    { word: "reebok", weight: 3 },
    { word: "new balance", weight: 3 },
    { word: "under armour", weight: 3 },
    { word: "converse", weight: 3 },
    { word: "vans", weight: 3 },
    { word: "gucci", weight: 3 },
    { word: "louis vuitton", weight: 3 },
    { word: "prada", weight: 3 },
    { word: "chanel", weight: 3 },
    { word: "hermes", weight: 3 },
    { word: "burberry", weight: 3 },
    { word: "versace", weight: 3 },
    { word: "balenciaga", weight: 3 },
    { word: "off-white", weight: 3 },
    { word: "supreme", weight: 3 },
    // ── Güçlü Aksiyon Terimleri (TR) ──
    { word: "sepete ekle", weight: 3 },
    { word: "satın al", weight: 3 },
    { word: "hemen al", weight: 3 },
    { word: "sipariş ver", weight: 3 },
    { word: "ödeme yap", weight: 3 },
    { word: "sepetim", weight: 3 },
    { word: "favorilerim", weight: 2 },
    { word: "beğendiklerim", weight: 2 },
    { word: "indirim", weight: 2 },
    { word: "kampanya", weight: 2 },
    { word: "fırsat", weight: 2 },
    { word: "kupon", weight: 2 },
    { word: "kargo bedava", weight: 3 },
    { word: "ücretsiz kargo", weight: 3 },
    { word: "iade", weight: 2 },
    { word: "garanti", weight: 2 },
    { word: "stokta", weight: 2 },
    { word: "tükeniyor", weight: 2 },
    { word: "son adet", weight: 3 },
    // ── Güçlü Aksiyon Terimleri (EN) ──
    { word: "add to cart", weight: 3 },
    { word: "buy now", weight: 3 },
    { word: "checkout", weight: 3 },
    { word: "place order", weight: 3 },
    { word: "order now", weight: 3 },
    { word: "add to bag", weight: 3 },
    { word: "wishlist", weight: 2 },
    { word: "discount", weight: 2 },
    { word: "sale", weight: 2 },
    { word: "offer", weight: 2 },
    { word: "promo", weight: 2 },
    { word: "coupon", weight: 2 },
    { word: "free shipping", weight: 3 },
    { word: "free delivery", weight: 3 },
    { word: "out of stock", weight: 2 },
    { word: "in stock", weight: 2 },
    { word: "limited stock", weight: 3 },
    { word: "flash sale", weight: 3 },
    { word: "clearance", weight: 2 },
    { word: "deal", weight: 2 },
    { word: "return policy", weight: 2 },
    { word: "refund", weight: 2 },
    // ── Zayıf ──
    { word: "ürün", weight: 1 },
    { word: "stok", weight: 1 },
    { word: "fiyat", weight: 1 },
    { word: "mağaza", weight: 1 },
    { word: "bedava", weight: 1 },
    { word: "price", weight: 1 },
    { word: "cart", weight: 1 },
    { word: "shop", weight: 1 },
    { word: "store", weight: 1 },
    { word: "product", weight: 1 },
    { word: "item", weight: 1 },
    { word: "brand", weight: 1 },
    { word: "size", weight: 1 },
    { word: "beden", weight: 1 },
    { word: "renk", weight: 1 },
    { word: "color", weight: 1 },
  ],

  // ════════════════════════════════════════════════════════════════════════════
  messages: [
    // ── Mesajlaşma Uygulamaları ──
    { word: "whatsapp", weight: 3 },
    { word: "telegram", weight: 3 },
    { word: "signal", weight: 3 },
    { word: "discord", weight: 3 },
    { word: "slack", weight: 3 },
    { word: "messenger", weight: 3 },
    { word: "skype", weight: 3 },
    { word: "viber", weight: 3 },
    { word: "line", weight: 2 },
    { word: "wechat", weight: 3 },
    { word: "kakaotalk", weight: 3 },
    { word: "imessage", weight: 3 },
    { word: "teams", weight: 3 },
    // ── Sosyal Medya ──
    { word: "instagram", weight: 3 },
    { word: "twitter", weight: 3 },
    { word: "x.com", weight: 3 },
    { word: "snapchat", weight: 3 },
    { word: "tiktok", weight: 3 },
    { word: "facebook", weight: 3 },
    { word: "linkedin", weight: 3 },
    { word: "reddit", weight: 3 },
    { word: "threads", weight: 3 },
    { word: "mastodon", weight: 3 },
    { word: "bluesky", weight: 3 },
    { word: "tumblr", weight: 2 },
    { word: "pinterest", weight: 2 },
    // ── TR Güçlü ──
    { word: "yazıyor", weight: 3 },
    { word: "görüldü", weight: 3 },
    { word: "iletildi", weight: 3 },
    { word: "çevrimiçi", weight: 3 },
    { word: "son görülme", weight: 3 },
    { word: "sesli arama", weight: 3 },
    { word: "görüntülü arama", weight: 3 },
    { word: "grup mesaj", weight: 3 },
    { word: "yeni mesaj", weight: 3 },
    { word: "okunmadı", weight: 3 },
    { word: "okundu", weight: 2 },
    { word: "iletilmedi", weight: 2 },
    { word: "ekran görüntüsü alındı", weight: 3 },
    { word: "yanıtla", weight: 2 },
    { word: "ilet", weight: 2 },
    // ── EN Güçlü ──
    { word: "is typing", weight: 3 },
    { word: "seen", weight: 2 },
    { word: "delivered", weight: 2 },
    { word: "online", weight: 2 },
    { word: "last seen", weight: 3 },
    { word: "read receipts", weight: 3 },
    { word: "voice call", weight: 3 },
    { word: "video call", weight: 3 },
    { word: "missed call", weight: 3 },
    { word: "group chat", weight: 3 },
    { word: "new message", weight: 3 },
    { word: "unread", weight: 3 },
    { word: "dm", weight: 2 },
    { word: "direct message", weight: 3 },
    { word: "reply", weight: 2 },
    { word: "forwarded", weight: 2 },
    { word: "screenshot taken", weight: 3 },
    { word: "muted", weight: 2 },
    { word: "blocked", weight: 2 },
    { word: "pinned message", weight: 2 },
    // ── E-posta ──
    { word: "gmail", weight: 3 },
    { word: "outlook", weight: 3 },
    { word: "yahoo mail", weight: 3 },
    { word: "inbox", weight: 2 },
    { word: "gelen kutusu", weight: 2 },
    { word: "compose", weight: 2 },
    { word: "reply all", weight: 3 },
    { word: "forward", weight: 1 },
    { word: "subject:", weight: 2 },
    { word: "konu:", weight: 2 },
    { word: "cc:", weight: 2 },
    { word: "bcc:", weight: 2 },
    // ── Zayıf ──
    { word: "mesaj", weight: 1 },
    { word: "message", weight: 1 },
    { word: "chat", weight: 1 },
    { word: "konuşma", weight: 1 },
    { word: "grup", weight: 1 },
    { word: "group", weight: 1 },
    { word: "bildirim", weight: 1 },
    { word: "notification", weight: 1 },
    { word: "follow", weight: 1 },
    { word: "takip", weight: 1 },
    { word: "like", weight: 1 },
    { word: "comment", weight: 1 },
    { word: "yorum", weight: 1 },
    { word: "retweet", weight: 1 },
    { word: "share", weight: 1 },
    { word: "paylaş", weight: 1 },
  ],

  // ════════════════════════════════════════════════════════════════════════════
  documents: [
    // ── TR Resmi Belgeler ──
    { word: "fatura", weight: 3 },
    { word: "dekont", weight: 3 },
    { word: "makbuz", weight: 3 },
    { word: "e-fatura", weight: 3 },
    { word: "e-arşiv", weight: 3 },
    { word: "irsaliye", weight: 3 },
    { word: "fiş", weight: 2 },
    { word: "sözleşme", weight: 3 },
    { word: "iban", weight: 3 },
    { word: "tc kimlik", weight: 3 },
    { word: "t.c. kimlik", weight: 3 },
    { word: "kimlik no", weight: 3 },
    { word: "nüfus cüzdanı", weight: 3 },
    { word: "e-devlet", weight: 3 },
    { word: "e-nabız", weight: 3 },
    { word: "sgk", weight: 3 },
    { word: "vergi levhası", weight: 3 },
    { word: "vergi dairesi", weight: 3 },
    { word: "vergi no", weight: 3 },
    { word: "mükellefiyet", weight: 3 },
    { word: "ehliyet", weight: 3 },
    { word: "pasaport", weight: 3 },
    { word: "vize", weight: 3 },
    { word: "uçak bileti", weight: 3 },
    { word: "otobüs bileti", weight: 3 },
    { word: "tren bileti", weight: 3 },
    { word: "rezervasyon", weight: 3 },
    { word: "otel rezervasyon", weight: 3 },
    { word: "barkod", weight: 2 },
    { word: "qr kod", weight: 2 },
    { word: "ekstre", weight: 3 },
    { word: "hesap özeti", weight: 3 },
    { word: "banka ekstresi", weight: 3 },
    { word: "kredi kartı ekstresi", weight: 3 },
    { word: "sigorta poliçesi", weight: 3 },
    { word: "poliçe", weight: 3 },
    { word: "kira sözleşmesi", weight: 3 },
    { word: "tapu", weight: 3 },
    { word: "ipotek", weight: 3 },
    { word: "belediye", weight: 2 },
    { word: "elektrik faturası", weight: 3 },
    { word: "su faturası", weight: 3 },
    { word: "doğalgaz faturası", weight: 3 },
    { word: "internet faturası", weight: 3 },
    { word: "transkript", weight: 3 },
    { word: "diploma", weight: 3 },
    { word: "sertifika", weight: 3 },
    { word: "rapor", weight: 2 },
    { word: "tıbbi rapor", weight: 3 },
    { word: "reçete", weight: 3 },
    { word: "laboratuvar sonucu", weight: 3 },
    // ── EN Resmi Belgeler ──
    { word: "invoice", weight: 3 },
    { word: "receipt", weight: 3 },
    { word: "contract", weight: 3 },
    { word: "agreement", weight: 3 },
    { word: "passport", weight: 3 },
    { word: "visa", weight: 3 },
    { word: "boarding pass", weight: 3 },
    { word: "ticket", weight: 3 },
    { word: "reservation", weight: 3 },
    { word: "confirmation", weight: 2 },
    { word: "booking", weight: 2 },
    { word: "barcode", weight: 2 },
    { word: "qr code", weight: 2 },
    { word: "bank statement", weight: 3 },
    { word: "account summary", weight: 3 },
    { word: "credit card statement", weight: 3 },
    { word: "insurance policy", weight: 3 },
    { word: "lease agreement", weight: 3 },
    { word: "mortgage", weight: 3 },
    { word: "utility bill", weight: 3 },
    { word: "electricity bill", weight: 3 },
    { word: "water bill", weight: 3 },
    { word: "tax return", weight: 3 },
    { word: "tax form", weight: 3 },
    { word: "w-2", weight: 3 },
    { word: "1099", weight: 3 },
    { word: "social security", weight: 3 },
    { word: "driver license", weight: 3 },
    { word: "national id", weight: 3 },
    { word: "certificate", weight: 3 },
    { word: "diploma", weight: 3 },
    { word: "transcript", weight: 3 },
    { word: "prescription", weight: 3 },
    { word: "lab result", weight: 3 },
    { word: "medical report", weight: 3 },
    { word: "insurance card", weight: 3 },
    { word: "membership card", weight: 2 },
    { word: "statement", weight: 2 },
    { word: "order number", weight: 2 },
    { word: "tracking number", weight: 2 },
    { word: "reference number", weight: 2 },
    { word: "pdf", weight: 2 },
    { word: "document", weight: 2 },
    { word: "report", weight: 2 },
    // ── Zayıf ──
    { word: "tutar", weight: 1 },
    { word: "adres", weight: 1 },
    { word: "form", weight: 1 },
    { word: "dosya", weight: 1 },
    { word: "imza", weight: 1 },
    { word: "signature", weight: 1 },
    { word: "onay", weight: 1 },
    { word: "approval", weight: 1 },
    { word: "no:", weight: 1 },
    { word: "ref:", weight: 1 },
    { word: "amount", weight: 1 },
    { word: "total", weight: 1 },
    { word: "tarih", weight: 1 },
    { word: "date", weight: 1 },
    { word: "address", weight: 1 },
  ],

  // ════════════════════════════════════════════════════════════════════════════
  ideas: [
    // ── Tasarım Araçları ──
    { word: "figma", weight: 3 },
    { word: "adobe xd", weight: 3 },
    { word: "sketch", weight: 3 },
    { word: "invision", weight: 3 },
    { word: "zeplin", weight: 3 },
    { word: "framer", weight: 3 },
    { word: "canva", weight: 3 },
    { word: "adobe illustrator", weight: 3 },
    { word: "adobe photoshop", weight: 3 },
    { word: "adobe indesign", weight: 3 },
    { word: "affinity", weight: 3 },
    { word: "procreate", weight: 3 },
    { word: "midjourney", weight: 3 },
    { word: "dall-e", weight: 3 },
    { word: "stable diffusion", weight: 3 },
    // ── İlham & Keşif Platformları ──
    { word: "dribbble", weight: 3 },
    { word: "behance", weight: 3 },
    { word: "pinterest", weight: 3 },
    { word: "unsplash", weight: 3 },
    { word: "awwwards", weight: 3 },
    { word: "producthunt", weight: 3 },
    { word: "designspiration", weight: 3 },
    { word: "coolors", weight: 3 },
    { word: "fontpair", weight: 3 },
    { word: "google fonts", weight: 3 },
    // ── Verimlilik & Not Araçları ──
    { word: "notion", weight: 3 },
    { word: "miro", weight: 3 },
    { word: "obsidian", weight: 3 },
    { word: "roam", weight: 2 },
    { word: "evernote", weight: 3 },
    { word: "onenote", weight: 3 },
    { word: "bear", weight: 2 },
    { word: "craft", weight: 2 },
    { word: "logseq", weight: 2 },
    { word: "trello", weight: 3 },
    { word: "asana", weight: 3 },
    { word: "jira", weight: 3 },
    { word: "linear", weight: 3 },
    { word: "clickup", weight: 3 },
    { word: "monday", weight: 2 },
    { word: "basecamp", weight: 3 },
    // ── Tasarım Terimleri (EN) ──
    { word: "wireframe", weight: 3 },
    { word: "mockup", weight: 3 },
    { word: "prototype", weight: 3 },
    { word: "moodboard", weight: 3 },
    { word: "ui design", weight: 3 },
    { word: "ux design", weight: 3 },
    { word: "design system", weight: 3 },
    { word: "style guide", weight: 3 },
    { word: "brand guide", weight: 3 },
    { word: "typography", weight: 2 },
    { word: "color palette", weight: 2 },
    { word: "font pairing", weight: 2 },
    { word: "layout", weight: 2 },
    { word: "grid system", weight: 2 },
    { word: "component", weight: 2 },
    { word: "design token", weight: 3 },
    { word: "spacing", weight: 2 },
    { word: "gradient", weight: 2 },
    { word: "illustration", weight: 2 },
    { word: "icon set", weight: 2 },
    { word: "asset", weight: 2 },
    { word: "export", weight: 1 },
    { word: "frame", weight: 2 },
    { word: "layer", weight: 2 },
    { word: "artboard", weight: 3 },
    // ── Tasarım Terimleri (TR) ──
    { word: "tasarım", weight: 2 },
    { word: "tipografi", weight: 2 },
    { word: "renk paleti", weight: 2 },
    { word: "kullanıcı arayüzü", weight: 3 },
    { word: "kullanıcı deneyimi", weight: 3 },
    { word: "prototip", weight: 3 },
    { word: "eskiz", weight: 2 },
    { word: "taslak", weight: 2 },
    { word: "şablon", weight: 2 },
    { word: "ilham", weight: 2 },
    { word: "referans", weight: 1 },
    // ── Kodlama & Teknik ──
    { word: "github", weight: 3 },
    { word: "stackoverflow", weight: 3 },
    { word: "codepen", weight: 3 },
    { word: "codesandbox", weight: 3 },
    { word: "replit", weight: 3 },
    { word: "vercel", weight: 3 },
    { word: "netlify", weight: 3 },
    { word: "snippet", weight: 2 },
    { word: "code", weight: 1 },
    { word: "api", weight: 2 },
    { word: "function", weight: 1 },
    { word: "algorithm", weight: 2 },
    { word: "roadmap", weight: 2 },
    // ── Zayıf ──
    { word: "fikir", weight: 1 },
    { word: "idea", weight: 1 },
    { word: "note", weight: 1 },
    { word: "not", weight: 1 },
    { word: "todo", weight: 1 },
    { word: "yapılacaklar", weight: 1 },
    { word: "plan", weight: 1 },
    { word: "creative", weight: 1 },
    { word: "art", weight: 1 },
    { word: "inspiration", weight: 2 },
  ],

  // ════════════════════════════════════════════════════════════════════════════
  media: [
    // ── TR Platformlar ──
    { word: "exxen", weight: 3 },
    { word: "blutv", weight: 3 },
    { word: "gain", weight: 3 },
    { word: "puhutv", weight: 3 },
    { word: "tod", weight: 3 },
    { word: "tabii", weight: 3 },
    { word: "mubi", weight: 3 },
    // ── Global Platformlar ──
    { word: "netflix", weight: 3 },
    { word: "disney+", weight: 3 },
    { word: "disney plus", weight: 3 },
    { word: "hbo max", weight: 3 },
    { word: "max", weight: 2 },
    { word: "amazon prime", weight: 3 },
    { word: "prime video", weight: 3 },
    { word: "apple tv", weight: 3 },
    { word: "hulu", weight: 3 },
    { word: "peacock", weight: 3 },
    { word: "paramount+", weight: 3 },
    { word: "youtube", weight: 3 },
    { word: "youtube premium", weight: 3 },
    { word: "twitch", weight: 3 },
    { word: "crunchyroll", weight: 3 },
    { word: "funimation", weight: 3 },
    { word: "viki", weight: 3 },
    { word: "viu", weight: 3 },
    { word: "iqiyi", weight: 3 },
    { word: "imdb", weight: 3 },
    // ── Müzik Platformları ──
    { word: "spotify", weight: 3 },
    { word: "apple music", weight: 3 },
    { word: "youtube music", weight: 3 },
    { word: "deezer", weight: 3 },
    { word: "tidal", weight: 3 },
    { word: "soundcloud", weight: 3 },
    { word: "bandcamp", weight: 3 },
    // ── Podcast ──
    { word: "podcast", weight: 3 },
    { word: "spotify podcast", weight: 3 },
    { word: "apple podcasts", weight: 3 },
    { word: "google podcasts", weight: 3 },
    // ── İçerik Terimleri (TR) ──
    { word: "sezon", weight: 2 },
    { word: "bölüm", weight: 2 },
    { word: "fragman", weight: 2 },
    { word: "izle", weight: 2 },
    { word: "film", weight: 2 },
    { word: "dizi", weight: 2 },
    { word: "belgesel", weight: 2 },
    { word: "anime", weight: 2 },
    { word: "altyazı", weight: 2 },
    { word: "dublaj", weight: 2 },
    { word: "kaldığım yerden devam et", weight: 3 },
    { word: "yeni bölüm", weight: 3 },
    { word: "oyuncu kadrosu", weight: 2 },
    { word: "yönetmen", weight: 2 },
    { word: "imdb puanı", weight: 3 },
    { word: "rotten tomatoes", weight: 3 },
    { word: "yapımcı", weight: 2 },
    // ── İçerik Terimleri (EN) ──
    { word: "episode", weight: 2 },
    { word: "season", weight: 2 },
    { word: "trailer", weight: 2 },
    { word: "watch now", weight: 3 },
    { word: "continue watching", weight: 3 },
    { word: "new episode", weight: 3 },
    { word: "series", weight: 2 },
    { word: "movie", weight: 2 },
    { word: "documentary", weight: 2 },
    { word: "subtitle", weight: 2 },
    { word: "dubbed", weight: 2 },
    { word: "cast", weight: 2 },
    { word: "director", weight: 2 },
    { word: "now streaming", weight: 3 },
    { word: "coming soon", weight: 2 },
    { word: "binge", weight: 2 },
    { word: "watchlist", weight: 3 },
    { word: "my list", weight: 2 },
    { word: "rating", weight: 2 },
    { word: "reviews", weight: 1 },
    { word: "genre", weight: 1 },
    { word: "drama", weight: 1 },
    { word: "comedy", weight: 1 },
    { word: "thriller", weight: 1 },
    { word: "action", weight: 1 },
    { word: "horror", weight: 1 },
    { word: "sci-fi", weight: 1 },
    // ── Oyun ──
    { word: "steam", weight: 3 },
    { word: "epic games", weight: 3 },
    { word: "playstation", weight: 3 },
    { word: "xbox", weight: 3 },
    { word: "nintendo", weight: 3 },
    { word: "game pass", weight: 3 },
    { word: "ps plus", weight: 3 },
    // ── Zayıf ──
    { word: "watch", weight: 1 },
    { word: "play", weight: 1 },
    { word: "resume", weight: 1 },
    { word: "stream", weight: 1 },
  ],

  other: [],
};

// ─── Normalize ───────────────────────────────────────────────────────────────
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/İ/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ç/g, "c")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/â|î|û/g, "i")
    .replace(/[^a-z0-9\s:.,&+\-/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Build normalized keyword map once at module load
const KEYWORDS = Object.fromEntries(
  Object.entries(RAW).map(([cat, items]) => [
    cat,
    items.map((k) => ({ word: normalize(k.word), weight: k.weight })),
  ])
) as Record<AutoCategoryKey, { word: string; weight: number }[]>;

// ─── Scorer ──────────────────────────────────────────────────────────────────
function scoreCategory(text: string, cat: AutoCategoryKey): number {
  let score = 0;
  for (const { word, weight } of KEYWORDS[cat]) {
    if (word && text.includes(word)) score += weight;
  }
  return score;
}

// ─── Filename'den uygulama adı çıkar ─────────────────────────────────────────
function extractAppNameFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  const match = lower.match(/com\.([a-z0-9.]+)/);
  if (match) return match[1].replace(/\./g, " ");
  return "";
}

// ─── Belirsizlik skoru: iki kategori çok yakınsa "other" dön ─────────────────
const AMBIGUITY_THRESHOLD = 2; // Fark bu değerden azsa belirsiz say
const MIN_CONFIDENCE = 3;      // Kazanan skor en az bu kadar olmalı

// ─── Ana kategori çıkarım fonksiyonu ─────────────────────────────────────────
export function inferCategoryKeyFromText(
  text: string,
  filename = ""
): AutoCategoryKey {
  const normalized = normalize(text);
  const filenameHint = normalize(extractAppNameFromFilename(filename));
  const combined = `${normalized} ${filenameHint}`.trim();

  const scores: Record<AutoCategoryKey, number> = {
    shopping: scoreCategory(combined, "shopping"),
    messages: scoreCategory(combined, "messages"),
    documents: scoreCategory(combined, "documents"),
    ideas: scoreCategory(combined, "ideas"),
    media: scoreCategory(combined, "media"),
    other: 0,
  };

  // Fiyat sinyali varsa — ama belge skoru daha yüksekse belgeye bırak
  if (PRICE_REGEX.test(text)) {
    if (scores.documents >= scores.shopping) {
      scores.documents += 2;
    } else {
      scores.shopping += 2;
    }
  }

  const categories: AutoCategoryKey[] = ["shopping", "messages", "documents", "ideas", "media"];
  const sorted = [...categories].sort((a, b) => scores[b] - scores[a]);
  const winner = sorted[0];
  const runnerUp = sorted[1];

  const winnerScore = scores[winner];
  const runnerScore = scores[runnerUp];

  // Yeterli güven yoksa "other" dön
  if (winnerScore < MIN_CONFIDENCE) return "other";

  // İki kategori çok yakınsa "other" dön (yanlış kategorilendirme yerine)
  if (winnerScore - runnerScore < AMBIGUITY_THRESHOLD && winnerScore < 6) return "other";

  return winner;
}

// ─── OCR + kategori ──────────────────────────────────────────────────────────
export async function extractTextFromImage(uri: string): Promise<string> {
  try {
    const result = await MlkitOcr.recognizeText(await resolveFileUri(uri));
    return (result.text ?? "").trim();
  } catch (e) {
    return "";
  }
}

export async function analyzeScreenshot(
  uri: string,
  fallbackText = ""
): Promise<{ text: string; categoryKey: AutoCategoryKey }> {
  const text = await extractTextFromImage(uri);
  const merged = `${text} ${fallbackText}`.trim();

  // Dil tespiti + gerekirse çeviri
  const { text: normalizedText } = await normalizeToEnglish(
    merged,
    promptModelDownload
  );

  const categoryKey = inferCategoryKeyFromText(normalizedText, fallbackText);
  return { text, categoryKey }; // kullanıcıya orijinal metin döner
}

// Geriye dönük uyumluluk
export async function autoCategoryKeyFromImage(
  uri: string,
  fallbackText = ""
): Promise<AutoCategoryKey> {
  try {
    const result = await MlkitOcr.recognizeText(await resolveFileUri(uri));
    const ocrText = result.text ?? "";
    const merged = `${ocrText} ${fallbackText}`.trim();

    // Dil tespiti + gerekirse çeviri
    const { text: normalizedText } = await normalizeToEnglish(
      merged,
      promptModelDownload
    );

    return inferCategoryKeyFromText(normalizedText, fallbackText);
  } catch {
    return inferCategoryKeyFromText(fallbackText, fallbackText);
  }
}