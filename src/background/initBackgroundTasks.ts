import * as TaskManager from "expo-task-manager";

import { registerScreenshotScanTask, unregisterScreenshotScanTask } from "./screenshotScanTask";

async function cleanupStaleTasks() {
    try {
        const tasks = await TaskManager.getRegisteredTasksAsync();
        for (const t of tasks) {
            if (!TaskManager.isTaskDefined(t.taskName)) {
                await TaskManager.unregisterTaskAsync(t.taskName);
            }
        }
    } catch {
        // ignore
    }
}

export async function syncBackgroundTasks(params: { autoScanEnabled: boolean }) {
    await cleanupStaleTasks();

    if (params.autoScanEnabled) {
        await registerScreenshotScanTask();
    } else {
        await unregisterScreenshotScanTask();
    }
}