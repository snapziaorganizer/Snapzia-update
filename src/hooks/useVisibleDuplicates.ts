import { useMemo } from "react";
import { useScreenshots } from "../store/screenshots";
import { useFolders } from "../store/folders";
import { findDuplicateGroups } from "../utils/findDuplicates";

// Gizli klasördeki görüntüler kopya taramasına girmez: ne listelenir ne de "kopya" diye silinir.
export function useVisibleDuplicates() {
    const { screenshots } = useScreenshots();
    const { secretHiddenIds } = useFolders();
    const duplicateGroups = useMemo(
        () => findDuplicateGroups(screenshots.filter((s) => !secretHiddenIds.has(s.id))),
        [screenshots, secretHiddenIds]
    );
    const duplicateCount = useMemo(() => duplicateGroups.reduce((n, g) => n + g.length - 1, 0), [duplicateGroups]);
    return { duplicateGroups, duplicateCount };
}
