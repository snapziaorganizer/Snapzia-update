import { useFavorites } from "../store/favorites";
import { useFolders } from "../store/folders";
import { usePending } from "../store/pending";
import { useScreenshots } from "../store/screenshots";

export function useDeleteScreenshot() {
    const { removeScreenshot } = useScreenshots();
    const { removeFavorite, isFavorite } = useFavorites();
    const { removePending } = usePending();
    const { removeScreenshotFromAllFolders } = useFolders();

    return (screenshotId: string) => {
        // 1) main list
        removeScreenshot(screenshotId);

        // 2) favorites
        if (isFavorite(screenshotId)) removeFavorite(screenshotId);

        // 3) pending
        removePending(screenshotId);

        // 4) folders
        removeScreenshotFromAllFolders(screenshotId);
    };
}