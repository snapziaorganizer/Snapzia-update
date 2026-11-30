/**
 * injectAds utility
 * Verilen listeyi satırlara böler ve her 4 satırda bir reklam satırı ekler.
 * FlatList'te numColumns={1} ile kullanılır, her satır kendi içinde N item render eder.
 */

export type AdRow = { type: "ad"; key: string };
export type ItemRow<T> = { type: "items"; items: T[]; key: string };
export type Row<T> = ItemRow<T> | AdRow;

export function injectAds<T extends { id: string }>(
    data: T[],
    numColumns: number = 2,
    adEveryNRows: number = 4
): Row<T>[] {
    const rows: Row<T>[] = [];
    let adCount = 0;
    let rowCount = 0;
    const adsEnabled = adEveryNRows > 0;

    for (let i = 0; i < data.length; i += numColumns) {
        const chunk = data.slice(i, i + numColumns);
        rows.push({ type: "items", items: chunk, key: chunk[0].id });
        rowCount++;

        if (adsEnabled && rowCount % adEveryNRows === 0) {
            rows.push({ type: "ad", key: `ad_${adCount++}` });
        }
    }

    return rows;
}