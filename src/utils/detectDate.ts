// Ekran goruntusu metninden gelecekteki bir tarih bulur (cevrimdisi).
// "Yarin", "cuma gunu" gibi goreli ifadeler kapsam disi.

// Aksan ve buyuk/kucuk harf farkini kaldirir ("ARALIK" = "Aralık").
const normalize = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i");

// Her ay icin: tr, en, es, fr, it, de, ru adlari ve yaygin kisaltmalar
const MONTH_NAMES = [
    "ocak oca january jan enero ene janvier janv gennaio gen januar января янв",
    "subat sub february feb febrero fevrier fevr febbraio februar февраля фев",
    "mart march mar marzo mars marz марта мар",
    "nisan nis april apr abril abr avril avr aprile апреля апр",
    "mayis may mayo mai maggio mag мая",
    "haziran haz june jun junio juin giugno giu juni июня июн",
    "temmuz tem july jul julio juillet juil luglio lug juli июля июл",
    "agustos agu august aug agosto ago aout ago августа авг",
    "eylul eyl september sept sep septiembre septembre settembre сентября сен",
    "ekim eki october oct octubre octobre ottobre ott oktober okt октября окт",
    "kasim kas november nov noviembre novembre ноября ноя",
    "aralik ara december dec diciembre dic decembre dicembre dezember dez декабря дек",
];

const MONTHS = new Map<string, number>();
MONTH_NAMES.forEach((names, i) => names.split(" ").forEach((n) => MONTHS.set(normalize(n), i + 1)));
// Uzun adlar once denenir
const M = [...MONTHS.keys()].sort((a, b) => b.length - a.length).join("|");

// Bu kelimelerin yakinindaki tarih onceliklidir
const KEYWORDS = normalize(
    "son odeme|son tarih|vade|randevu|ucus|teslimat|etkinlik|toplanti|rezervasyon|" +
    "due|deadline|appointment|flight|delivery|expires|meeting|booking|reservation|" +
    "vencimiento|cita|vuelo|entrega|echeance|rendez-vous|livraison|scadenza|appuntamento|volo|consegna|" +
    "fallig|termin|flug|lieferung|срок|прием|рейс|доставка|встреча"
).split("|");

const DAY = 24 * 60 * 60 * 1000;

type Found = { index: number; end: number; day: number; month: number; year?: number };

function findCandidates(text: string, monthFirst: boolean): Found[] {
    const found: Found[] = [];
    const scan = (re: RegExp, map: (m: RegExpExecArray) => Omit<Found, "index" | "end"> | null) => {
        let m: RegExpExecArray | null;
        while ((m = re.exec(text))) {
            const d = map(m);
            if (d) found.push({ ...d, index: m.index, end: m.index + m[0].length });
        }
    };
    const END = "(?![0-9a-zа-я])";
    const START = "(?:^|[^0-9a-zа-я.,/:-])";

    // 2026-12-15
    scan(new RegExp(`${START}(20\\d\\d)-(\\d{1,2})-(\\d{1,2})(?!\\d)`, "g"), (m) => ({
        year: +m[1], month: +m[2], day: +m[3],
    }));
    // 15.12.2026, 15/12/2026, 15-12-2026
    scan(new RegExp(`${START}(\\d{1,2})([./-])(\\d{1,2})\\2(20\\d\\d)(?!\\d)`, "g"), (m) => {
        let day = +m[1];
        let month = +m[3];
        if (month > 12 || (monthFirst && m[2] === "/" && day <= 12)) [day, month] = [month, day];
        return { day, month, year: +m[4] };
    });
    // 15/12 (yalniz gun/ay sirasi belli ise)
    scan(new RegExp(`${START}(\\d{1,2})/(\\d{1,2})(?![0-9/.,])`, "g"), (m) => {
        const a = +m[1];
        const b = +m[2];
        if (a > 12 && b <= 12) return { day: a, month: b };
        if (b > 12 && a <= 12) return { day: b, month: a };
        return null;
    });
    // 15 Aralik 2026, 15th of December, 15 de diciembre
    scan(
        new RegExp(
            `${START}(\\d{1,2})(?:st|nd|rd|th|er|\\.)?[ \\t]+(?:de |di |of )?(${M})${END}(?:\\.?,?[ \\t]+(?:de )?(20\\d\\d))?`,
            "g"
        ),
        (m) => ({ day: +m[1], month: MONTHS.get(m[2])!, year: m[3] ? +m[3] : undefined })
    );
    // December 15, 2026
    scan(
        new RegExp(
            `(?:^|[^a-zа-я])(${M})\\.?[ \\t]+(\\d{1,2})(?:st|nd|rd|th)?(?![0-9a-z:])(?:,?[ \\t]+(20\\d\\d))?`,
            "g"
        ),
        (m) => ({ month: MONTHS.get(m[1])!, day: +m[2], year: m[3] ? +m[3] : undefined })
    );
    return found;
}

// Tarihten hemen sonraki saat; yoksa 09:00
function findTime(after: string): [number, number] {
    const m = /^[^\n]{0,25}?(?:\n[^\n]{0,15}?)?(?<![\d.:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])(?:[ \t]*([ap])\.?m)?/.exec(after);
    if (!m) return [9, 0];
    let hour = +m[1];
    if (m[3] && hour <= 12) hour = (hour % 12) + (m[3] === "p" ? 12 : 0);
    return [hour, +m[2]];
}

function build(year: number, month: number, day: number, [h, min]: [number, number]): Date | null {
    const d = new Date(year, month - 1, day, h, min);
    return d.getMonth() === month - 1 && d.getDate() === day ? d : null;
}

export function detectUpcomingDate(
    rawText: string | undefined,
    options: { createdAt?: number; language?: string; now?: number } = {}
): Date | null {
    if (!rawText) return null;
    const text = normalize(rawText);
    const now = options.now ?? Date.now();
    const ref = options.createdAt || now;

    const results: { date: Date; priority: number; index: number }[] = [];
    for (const c of findCandidates(text, options.language === "en")) {
        const time = findTime(text.slice(c.end));
        const refYear = new Date(ref).getFullYear();
        let date = build(c.year ?? refYear, c.month, c.day, time);

        // Yil yazmiyorsa: goruntunun tarihinden sonraki en yakin gun, en fazla 6 ay ileri
        if (c.year === undefined) {
            if (date && date.getTime() < ref - DAY) date = build(refYear + 1, c.month, c.day, time);
            if (date && date.getTime() - ref > 183 * DAY) date = null;
        }
        if (!date || date.getTime() <= now || date.getTime() - now > 2 * 365 * DAY) continue;

        const around = text.slice(Math.max(0, c.index - 60), c.end + 30);
        results.push({ date, priority: KEYWORDS.some((k) => around.includes(k)) ? 1 : 0, index: c.index });
    }

    results.sort((a, b) => b.priority - a.priority || a.index - b.index);
    return results[0]?.date ?? null;
}
