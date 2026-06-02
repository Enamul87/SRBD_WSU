const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");
const net = require("net");

let mainWindow = null;
let reviewWindow = null;
let latestReviewData = null;
let backendProcess = null;
let isGoingBackFromReview = false;

function getBackendPath() {
    const developmentBackendPath = path.join(
        __dirname,
        "..",
        "backend"
    );

    const userBackendPath = path.join(
        os.homedir(),
        "Developer",
        "LesionAI",
        "backend"
    );

    if (fs.existsSync(path.join(developmentBackendPath, "main.py"))) {
        return developmentBackendPath;
    }

    if (fs.existsSync(path.join(userBackendPath, "main.py"))) {
        return userBackendPath;
    }

    return null;
}

function isBackendPortInUse(port) {
    return new Promise((resolve) => {
        const server = net.createServer();

        server.once("error", () => {
            resolve(true);
        });

        server.once("listening", () => {
            server.close(() => {
                resolve(false);
            });
        });

        server.listen(port, "127.0.0.1");
    });
}

async function startBackend() {
    const backendPath = getBackendPath();

    const portInUse = await isBackendPortInUse(8000);

    if (portInUse) {
        console.log("Backend is already running on port 8000.");
        return;
    }

    if (!backendPath) {
        console.error("Backend folder was not found.");
        return;
    }

    const venvPythonPath = path.join(
        backendPath,
        "venv",
        "bin",
        "python"
    );

    const pythonCommand = fs.existsSync(venvPythonPath)
        ? venvPythonPath
        : "python3";

    try {
        backendProcess = spawn(
            pythonCommand,
            [
                "-m",
                "uvicorn",
                "main:app",
                "--host",
                "127.0.0.1",
                "--port",
                "8000"
            ],
            {
                cwd: backendPath,
                stdio: "ignore"
            }
        );

        backendProcess.on("error", (error) => {
            console.error("Backend failed to start:", error.message);
            backendProcess = null;
        });

        backendProcess.on("exit", (code) => {
            console.log("Backend process exited with code:", code);
            backendProcess = null;
        });

    } catch (error) {
        console.error("Backend startup error:", error.message);
        backendProcess = null;
    }
}

function createMainWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });

    mainWindow.loadFile("index.html", {
        query: {
            mode: "inference"
        }
    });

    mainWindow.on("closed", () => {
        mainWindow = null;
        app.quit();
    });
}

function createReviewWindow() {
    reviewWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        parent: mainWindow,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });

    reviewWindow.loadFile("index.html", {
        query: {
            mode: "review"
        }
    });

    reviewWindow.on("closed", () => {
        reviewWindow = null;

        if (isGoingBackFromReview) {
            isGoingBackFromReview = false;
            return;
        }

        app.quit();
    });
}

ipcMain.handle("open-review-window", (event, reviewData) => {
    latestReviewData = reviewData;

    if (reviewWindow) {
        reviewWindow.focus();
        reviewWindow.webContents.send("review-data-updated", latestReviewData);
        return;
    }

    createReviewWindow();
});

ipcMain.handle("get-review-data", () => {
    return latestReviewData;
});

ipcMain.handle("go-back-from-review", () => {
    if (!reviewWindow) {
        return;
    }

    isGoingBackFromReview = true;
    reviewWindow.close();
});

app.whenReady().then(async () => {
    await startBackend();
    createMainWindow();
});

app.on("window-all-closed", () => {
    if (backendProcess) {
        try {
            backendProcess.kill();
        } catch (error) {
            console.error("Backend kill error:", error.message);
        }
    }

    app.quit();
});

app.on("before-quit", () => {
    if (backendProcess) {
        try {
            backendProcess.kill();
        } catch (error) {
            console.error("Backend kill error:", error.message);
        }
    }
});