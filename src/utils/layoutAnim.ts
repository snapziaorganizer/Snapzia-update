import { LayoutAnimation } from "react-native";

// Liste ogeleri eklenince/silinince/yer degistirince kayarak yerine oturur.
// Yalniz "update" ve "create" animasyonlanir; silinen ogeler hemen kalkar, kalanlar kayar.
// Degisikligi yapan state guncellemesinden hemen ONCE cagrilir.
export function animateList() {
    LayoutAnimation.configureNext({
        duration: 220,
        create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
        update: { type: LayoutAnimation.Types.easeInEaseOut },
    });
}
