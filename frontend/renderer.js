const { ipcRenderer } = require("electron");

const params = new URLSearchParams(window.location.search);
const windowMode = params.get("mode") || "inference";

const imageInput = document.getElementById("imageInput");
const canvas = document.getElementById("viewerCanvas");
const ctx = canvas.getContext("2d");

const predictButton = document.getElementById("predictButton");
const reviewUploadButton = document.getElementById("reviewUploadButton");
const zoomInButton = document.getElementById("zoomInButton");
const zoomOutButton = document.getElementById("zoomOutButton");
const resetZoomButton = document.getElementById("resetZoomButton");
const openReviewButton = document.getElementById("openReviewButton");
const annotationButton = document.getElementById("annotationButton");
const backButton = document.getElementById("backButton");
const caseMetadataForm = document.getElementById("caseMetadataForm");
const patientIdInput = document.getElementById("patientIdInput");
const ageInput = document.getElementById("ageInput");
const genderInput = document.getElementById("genderInput");
const clinicalNotesInput = document.getElementById("clinicalNotesInput");
const roleSelect = document.getElementById("roleSelect");
const contourToggle = document.getElementById("contourToggle");
const maskToggle = document.getElementById("maskToggle");
const heatmapToggle = document.getElementById("heatmapToggle");
const saveCaseButton = document.getElementById("saveCaseButton");

const summaryPatientId = document.getElementById("summaryPatientId");
const summaryAge = document.getElementById("summaryAge");
const summaryGender = document.getElementById("summaryGender");
const summaryCaseId = document.getElementById("summaryCaseId");
const summaryRole = document.getElementById("summaryRole");
const summaryStatus = document.getElementById("summaryStatus");
const summaryCreatedAt = document.getElementById("summaryCreatedAt");
const analysisArea = document.getElementById("analysisArea");
const analysisBoundary = document.getElementById("analysisBoundary");
const analysisConfidence = document.getElementById("analysisConfidence");
const analysisEce = document.getElementById("analysisEce");
const analysisLowSegments = document.getElementById("analysisLowSegments");

const statusText = document.getElementById("status");
const windowTitle = document.getElementById("windowTitle");

const loginScreen = document.getElementById("loginScreen");
const appShell = document.getElementById("appShell");
const loginUserIdInput = document.getElementById("loginUserIdInput");
const loginRoleSelect = document.getElementById("loginRoleSelect");
const loginButton = document.getElementById("loginButton");
const userChip = document.getElementById("userChip");
const viewerEmpty = document.getElementById("viewerEmpty");
const imageInputLabel = document.getElementById("imageInputLabel");

console.log("Renderer loaded successfully in", windowMode, "mode");

let currentImage = null;
let currentFile = null;
let currentImageDataUrl = null;
let currentOriginalFileName = "review_image.png";

let zoomLevel = 1;
let contourVisible = false;
let maskVisible = false;
let heatmapVisible = false;
let currentRole = "Sonologist";
let currentUserId = "";
let isLoggedIn = false;
let currentStats = null;

let annotationMode = false;
let isDrawing = false;
let imageLoaded = false;

let offsetX = 0;
let offsetY = 0;

let panMode = false;
let isPanning = false;

let startMouseX = 0;
let startMouseY = 0;

let startOffsetX = 0;
let startOffsetY = 0;

let returnToAnnotationAfterPan = false;

let annotations = [];
let currentStroke = [];
let currentCaseMetadata = null;

function showAppAfterLogin() {
    loginScreen.classList.add("hidden");
    appShell.classList.remove("hidden");

    roleSelect.value = currentRole;

    if (userChip) {
        userChip.innerText = `${currentUserId} · ${currentRole}`;
    }

    updateCaseSummary("Waiting");
    applyRolePermissions();

    setStatus(`${currentRole} logged in as ${currentUserId}`);
}

function requireLoginDefaultsForReviewWindow() {
    if (windowMode === "review") {
        loginScreen.classList.add("hidden");
        appShell.classList.remove("hidden");
        isLoggedIn = true;
    }
}

function createCaseId() {
    return `case_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function updateAnalysisPanel(stats = null) {
    analysisArea.innerText = stats?.lesion_area_px || "-";
    analysisBoundary.innerText = stats?.boundary_length_px || "-";
    analysisConfidence.innerText = stats?.mean_confidence || "-";
    analysisEce.innerText = stats?.ece || "-";
    analysisLowSegments.innerText = stats?.low_confidence_segments || "-";
}

function applyRolePermissions() {
    summaryRole.innerText = currentRole;

    if (windowMode !== "review") {
        return;
    }

    const canEdit = currentRole === "Expert Reviewer";
    annotationButton.disabled = !canEdit;
    reviewUploadButton.disabled = !canEdit;

    if (!canEdit) {
        annotationMode = false;
        canvas.style.cursor = "default";
        setStatus("Sonologist mode: read-only review.");
    }
}

function updateCaseSummary(statusValue = "Waiting") {

    if (!currentCaseMetadata) {
        summaryPatientId.innerText = "Not saved";
        summaryAge.innerText = "-";
        summaryGender.innerText = "-";
        summaryCaseId.innerText = "-";
        summaryRole.innerText = currentRole;
        summaryStatus.innerText = statusValue;
        summaryCreatedAt.innerText = "-";
        return;
    }

    summaryPatientId.innerText = currentCaseMetadata.patientId;
    summaryAge.innerText = currentCaseMetadata.age;
    summaryGender.innerText = currentCaseMetadata.gender;
    summaryCaseId.innerText = currentCaseMetadata.caseId || "-";
    summaryRole.innerText = currentCaseMetadata.role || currentRole;
    summaryStatus.innerText = statusValue;
    summaryCreatedAt.innerText = currentCaseMetadata.createdAt;
}

function setStatus(message) {
    statusText.innerText = message;
}


function isAllowedImageFile(file) {
    const allowedExtensions = [
        ".jpg",
        ".jpeg",
        ".png",
        ".dcm",
        ".dicom"
    ];

    const fileName = file.name.toLowerCase();

    return allowedExtensions.some(extension =>
        fileName.endsWith(extension)
    );
}

function isDicomFile(file) {
    const fileName = file.name.toLowerCase();

    return fileName.endsWith(".dcm") ||
        fileName.endsWith(".dicom");
}

function configureWindowMode() {

    if (windowMode === "inference") {

        windowTitle.innerText =
            "AI Inference Window";

        annotationButton.style.display = "none";
        backButton.style.display = "none";

        openReviewButton.style.display = "none";

        imageInput.style.display = "inline-block";

        predictButton.style.display = "inline-block";
        reviewUploadButton.style.display = "none";

        zoomInButton.style.display = "none";
        zoomOutButton.style.display = "none";
        resetZoomButton.style.display = "none";

        caseMetadataForm.style.display = "block";

        setStatus("Inference window ready");

    } else {

        windowTitle.innerText =
            "Interactive Review Window";

        imageInput.style.display = "none";
        caseMetadataForm.style.display = "none";

        predictButton.style.display = "none";
        reviewUploadButton.style.display = "inline-block";

        openReviewButton.style.display = "none";

        annotationButton.style.display =
            "inline-block";

        backButton.style.display =
            "inline-block";

        zoomInButton.style.display =
            "inline-block";

        zoomOutButton.style.display =
            "inline-block";

        resetZoomButton.style.display =
            "inline-block";

        setStatus("Review window ready");

        loadReviewData();
    }
}

function scalePoint(point) {

    return {
        x: offsetX + (point.x * zoomLevel),
        y: offsetY + (point.y * zoomLevel)
    };
}

function fileToDataUrl(file) {

    return new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);

        reader.onerror = reject;

        reader.readAsDataURL(file);
    });
}

function loadImageFromSource(source, file = null) {

    const image = new Image();

    image.onload = () => {

        canvas.width = image.width;
        canvas.height = image.height;

        currentImage = image;

        if (viewerEmpty) {
            viewerEmpty.style.display = "none";
        }

        canvas.style.display = "block";

        currentFile = file;

        imageLoaded = true;

        zoomLevel = 1;

        offsetX = 0;
        offsetY = 0;

        annotationMode = false;

        panMode = false;
        isPanning = false;

        isDrawing = false;

        annotations = [];
        currentStroke = [];

        drawImage();
    };

    image.src = source;
}

async function loadReviewData() {

    const reviewData =
        await ipcRenderer.invoke("get-review-data");

    if (!reviewData ||
        !reviewData.imageDataUrl) {

        setStatus(
            "No review data found."
        );

        return;
    }

    currentImageDataUrl =
        reviewData.imageDataUrl;

    currentOriginalFileName =
        reviewData.originalFileName || "review_image.png";

    contourVisible =
        reviewData.contourVisible === true;

    currentCaseMetadata =
        reviewData.caseMetadata || null;

    maskVisible = reviewData.maskVisible === true;
    heatmapVisible = reviewData.heatmapVisible === true;
    currentStats = reviewData.stats || null;
    currentRole = reviewData.role || currentCaseMetadata?.role || "Sonologist";
    currentUserId = reviewData.userId || currentCaseMetadata?.userId || "review_user";
    roleSelect.value = currentRole;
    contourToggle.checked = contourVisible;
    maskToggle.checked = maskVisible;
    heatmapToggle.checked = heatmapVisible;
    updateAnalysisPanel(currentStats);
    applyRolePermissions();

    updateCaseSummary("Under review");

    loadImageFromSource(
        currentImageDataUrl
    );

    setStatus(
        "Review data loaded."
    );
}

ipcRenderer.on(
    "review-data-updated",
    (event, reviewData) => {

        if (windowMode !== "review") {
            return;
        }

        if (!reviewData ||
            !reviewData.imageDataUrl) {

            return;
        }

        currentImageDataUrl =
            reviewData.imageDataUrl;

        currentOriginalFileName =
            reviewData.originalFileName || "review_image.png";

        contourVisible =
            reviewData.contourVisible === true;

        currentCaseMetadata =
            reviewData.caseMetadata || null;

        updateCaseSummary("Under review");

        loadImageFromSource(
            currentImageDataUrl
        );

        setStatus(
            "Review data updated."
        );
    }
);

imageInput.addEventListener(
    "change",
    async () => {

        const file =
            imageInput.files[0];

        if (!file) {
            return;
        }

        if (!isAllowedImageFile(file)) {
            alert(
                "Only JPG, PNG, DCM, or DICOM files are allowed."
            );

            imageInput.value = "";
            return;
        }

        currentFile = file;
        currentOriginalFileName = file.name || "review_image.png";

        if (imageInputLabel) {
            imageInputLabel.innerText = `✓ ${file.name}`;
        }

        updateCaseSummary("Image selected");

        if (isDicomFile(file)) {
            currentImageDataUrl = null;
            contourVisible = false;

            setStatus(
                "DICOM file selected. DICOM preview/prediction support needs backend decoding."
            );

            alert(
                "DICOM file selected. This file type is accepted, but prediction needs DICOM backend decoding support. Please use JPG or PNG for the current demo prediction."
            );

            return;
        }

        currentImageDataUrl =
            await fileToDataUrl(file);

        contourVisible = false;

        loadImageFromSource(
            currentImageDataUrl,
            file
        );

        setStatus(
            "Image loaded."
        );
    }
);
saveCaseButton.addEventListener(
    "click",
    () => {

        const patientId = patientIdInput.value.trim();
        const age = ageInput.value.trim();
        const gender = genderInput.value;
        const clinicalNotes = clinicalNotesInput.value.trim();
        currentRole = loginRoleSelect.value || roleSelect.value || "Sonologist";

        if (!patientId || !age || !gender) {

            alert(
                "Please fill Patient ID, Age, and Gender"
            );

            setStatus(
                "Required case metadata is missing."
            );

            return;
        }

        currentCaseMetadata = {
            caseId: createCaseId(),
            patientId,
            age,
            gender,
            clinicalNotes,
            role: currentRole,
            userId: currentUserId,
            status: "new",
            createdAt: new Date().toLocaleString()
        };

        updateCaseSummary("Metadata saved");

        setStatus(
            "Case metadata saved successfully. You can now run prediction."
        );
    }
);


function drawImage() {

    if (!currentImage ||
        !imageLoaded) {

        return;
    }

    ctx.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    const scaledWidth =
        currentImage.width * zoomLevel;

    const scaledHeight =
        currentImage.height * zoomLevel;

    ctx.drawImage(
        currentImage,
        offsetX,
        offsetY,
        scaledWidth,
        scaledHeight
    );

    if (maskVisible) {
        ctx.fillStyle = "rgba(0, 180, 180, 0.22)";
        ctx.beginPath();
        ctx.ellipse(offsetX + (350 * zoomLevel), offsetY + (270 * zoomLevel), 155 * zoomLevel, 95 * zoomLevel, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    if (heatmapVisible) {
        const gradient = ctx.createRadialGradient(
            offsetX + (350 * zoomLevel), offsetY + (270 * zoomLevel), 20 * zoomLevel,
            offsetX + (350 * zoomLevel), offsetY + (270 * zoomLevel), 170 * zoomLevel
        );
        gradient.addColorStop(0, "rgba(255, 0, 0, 0.45)");
        gradient.addColorStop(0.5, "rgba(255, 200, 0, 0.30)");
        gradient.addColorStop(1, "rgba(0, 200, 0, 0.18)");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.ellipse(offsetX + (350 * zoomLevel), offsetY + (270 * zoomLevel), 175 * zoomLevel, 115 * zoomLevel, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    if (contourVisible) {

        ctx.strokeStyle = "red";
        ctx.lineWidth = 3;

        ctx.beginPath();

        ctx.moveTo(
            offsetX + (220 * zoomLevel),
            offsetY + (180 * zoomLevel)
        );

        ctx.bezierCurveTo(
            offsetX + (320 * zoomLevel),
            offsetY + (120 * zoomLevel),

            offsetX + (430 * zoomLevel),
            offsetY + (140 * zoomLevel),

            offsetX + (470 * zoomLevel),
            offsetY + (240 * zoomLevel)
        );

        ctx.bezierCurveTo(
            offsetX + (500 * zoomLevel),
            offsetY + (330 * zoomLevel),

            offsetX + (430 * zoomLevel),
            offsetY + (400 * zoomLevel),

            offsetX + (320 * zoomLevel),
            offsetY + (390 * zoomLevel)
        );

        ctx.bezierCurveTo(
            offsetX + (230 * zoomLevel),
            offsetY + (380 * zoomLevel),

            offsetX + (180 * zoomLevel),
            offsetY + (300 * zoomLevel),

            offsetX + (220 * zoomLevel),
            offsetY + (180 * zoomLevel)
        );

        ctx.stroke();
    }

    ctx.strokeStyle = "lime";
    ctx.lineWidth = 3;

    annotations.forEach(stroke => {

        if (stroke.length < 2) {
            return;
        }

        ctx.beginPath();

        const firstPoint =
            scalePoint(stroke[0]);

        ctx.moveTo(
            firstPoint.x,
            firstPoint.y
        );

        for (let i = 1; i < stroke.length; i++) {

            const scaledPoint =
                scalePoint(stroke[i]);

            ctx.lineTo(
                scaledPoint.x,
                scaledPoint.y
            );
        }

        ctx.stroke();
    });
}

canvas.addEventListener(
    "mousedown",
    (event) => {

        if (windowMode !== "review") {
            return;
        }

        if (event.detail >= 2) {

            event.preventDefault();
            event.stopPropagation();

            returnToAnnotationAfterPan =
                annotationMode;

            panMode = true;

            annotationMode = false;

            isDrawing = false;
            isPanning = true;

            startMouseX =
                event.clientX;

            startMouseY =
                event.clientY;

            startOffsetX =
                offsetX;

            startOffsetY =
                offsetY;

            canvas.style.cursor =
                "grabbing";

            return;
        }

        if (panMode) {

            event.preventDefault();
            event.stopPropagation();

            isPanning = true;

            startMouseX =
                event.clientX;

            startMouseY =
                event.clientY;

            startOffsetX =
                offsetX;

            startOffsetY =
                offsetY;

            canvas.style.cursor =
                "grabbing";

            return;
        }

        if (!annotationMode) {
            return;
        }

        if (event.button !== 0) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();

        isDrawing = true;

        ctx.strokeStyle = "lime";
        ctx.lineWidth = 3;

        currentStroke = [];

        const x =
            (event.offsetX - offsetX)
            / zoomLevel;

        const y =
            (event.offsetY - offsetY)
            / zoomLevel;

        ctx.beginPath();

        ctx.moveTo(
            offsetX + (x * zoomLevel),
            offsetY + (y * zoomLevel)
        );

        currentStroke.push({
            x,
            y
        });
    }
);

canvas.addEventListener(
    "mousemove",
    (event) => {

        if (windowMode !== "review") {
            return;
        }

        if (panMode && isPanning) {

            event.preventDefault();
            event.stopPropagation();

            const dx =
                event.clientX - startMouseX;

            const dy =
                event.clientY - startMouseY;

            offsetX =
                startOffsetX + dx;

            offsetY =
                startOffsetY + dy;

            drawImage();

            return;
        }

        if (!annotationMode ||
            !isDrawing) {

            return;
        }

        event.preventDefault();
        event.stopPropagation();

        const scaledX =
            (event.offsetX - offsetX)
            / zoomLevel;

        const scaledY =
            (event.offsetY - offsetY)
            / zoomLevel;

        ctx.lineTo(
            offsetX + (scaledX * zoomLevel),
            offsetY + (scaledY * zoomLevel)
        );

        currentStroke.push({
            x: scaledX,
            y: scaledY
        });

        ctx.stroke();
    }
);

canvas.addEventListener(
    "mouseup",
    () => {

        if (windowMode !== "review") {
            return;
        }

        if (isPanning) {

            isPanning = false;

            panMode = false;

            if (
                returnToAnnotationAfterPan
            ) {

                annotationMode = true;

                canvas.style.cursor =
                    "crosshair";

            } else {

                canvas.style.cursor =
                    "default";
            }

            returnToAnnotationAfterPan =
                false;

            return;
        }

        if (!annotationMode) {
            return;
        }

        isDrawing = false;

        if (currentStroke.length > 0) {

            annotations.push(
                currentStroke
            );
        }
    }
);

window.addEventListener(
    "mouseup",
    () => {

        if (windowMode !== "review") {
            return;
        }

        if (isPanning) {

            isPanning = false;

            panMode = false;

            if (
                returnToAnnotationAfterPan
            ) {

                annotationMode = true;

                canvas.style.cursor =
                    "crosshair";

            } else {

                canvas.style.cursor =
                    "default";
            }

            returnToAnnotationAfterPan =
                false;
        }
    }
);

zoomInButton.addEventListener(
    "click",
    () => {

        zoomLevel += 0.1;

        if (zoomLevel > 5) {
            zoomLevel = 5;
        }

        drawImage();
    }
);

zoomOutButton.addEventListener(
    "click",
    () => {

        zoomLevel -= 0.1;

        if (zoomLevel < 0.2) {
            zoomLevel = 0.2;
        }

        drawImage();
    }
);

resetZoomButton.addEventListener(
    "click",
    () => {

        zoomLevel = 1;

        offsetX = 0;
        offsetY = 0;

        drawImage();
    }
);

predictButton.addEventListener(
    "click",
    async () => {

        const file =
            currentFile ||
            imageInput.files[0];

        if (!file) {

            alert(
                "Please select an image"
            );

            return;
        }

        if (!currentCaseMetadata) {

            alert(
                "Please save case metadata first"
            );

            setStatus(
                "Metadata required before prediction"
            );

            return;
        }

        if (isDicomFile(file)) {
            alert(
                "DICOM prediction is not active yet. Please use JPG or PNG for prediction until DICOM decoding is added to the backend."
            );

            setStatus(
                "DICOM prediction not available yet. Use JPG or PNG."
            );

            return;
        }

        const formData =
            new FormData();

        currentCaseMetadata.status = "inferencing";
        updateCaseSummary("Inferencing");

        formData.append(
            "file",
            file
        );

        setStatus(
            "Running AI analysis..."
        );

        try {

            const response =
                await fetch(
                    "http://127.0.0.1:8000/predict",
                    {
                        method: "POST",
                        body: formData
                    }
                );

            const data =
                await response.json();

            console.log(data);

            contourVisible = true;
            maskVisible = false;
            heatmapVisible = false;
            currentStats = data.stats || {
                lesion_area_px: "Demo",
                boundary_length_px: "Demo",
                mean_confidence: "Demo",
                ece: "Demo",
                low_confidence_segments: "Demo"
            };
            currentCaseMetadata.status = "pending_review";
            updateCaseSummary("Pending review");
            updateAnalysisPanel(currentStats);

            drawImage();

            setStatus(
                "Opening review window..."
            );

            await ipcRenderer.invoke(
                "open-review-window",
                {
                    imageDataUrl:
                        currentImageDataUrl,

                    contourVisible:
                        contourVisible,

                    maskVisible:
                        maskVisible,

                    heatmapVisible:
                        heatmapVisible,

                    stats:
                        currentStats,

                    role:
                        currentRole,

                    userId:
                        currentUserId,

                    originalFileName:
                        currentOriginalFileName,

                    caseMetadata:
                        currentCaseMetadata
                }
            );

            setStatus(
                "Review window opened."
            );

        } catch (error) {

            console.error(error);

            setStatus(
                "Prediction failed"
            );

            alert(
                "Backend connection failed"
            );
        }
    }
);

annotationButton.addEventListener(
    "click",
    () => {

        if (windowMode !== "review") {
            return;
        }

        if (currentRole !== "Expert Reviewer") {
            alert("Only Expert Reviewer can edit annotations.");
            setStatus("Editing blocked: Expert Reviewer role is required.");
            return;
        }

        annotationMode =
            !annotationMode;

        panMode = false;

        isPanning = false;

        returnToAnnotationAfterPan =
            false;

        if (annotationMode) {

            canvas.style.cursor =
                "crosshair";

            annotationButton.classList.add("active");

            setStatus(
                "Annotation mode enabled"
            );

        } else {

            canvas.style.cursor =
                "default";

            annotationButton.classList.remove("active");

            setStatus(
                "Annotation mode disabled"
            );
        }
    }
);

reviewUploadButton.addEventListener(
    "click",
    async () => {

        if (windowMode !== "review") {
            return;
        }

        if (currentRole !== "Expert Reviewer") {
            alert("Only Expert Reviewer can approve or upload review results.");
            setStatus("Upload blocked: Expert Reviewer role is required.");
            return;
        }

        const confirmed = confirm(
            "Do you want to upload?"
        );

        if (!confirmed) {
            return;
        }

        try {

            setStatus(
                "Uploading review result to server..."
            );

            const canvasImage = canvas.toDataURL("image/png");

            const response = await fetch(
                "http://127.0.0.1:8000/save-review",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        image: canvasImage,
                        annotations: annotations,
                        contourVisible: contourVisible,
                        uploadedAt: new Date().toISOString(),
                        originalFileName: currentOriginalFileName,
                        caseMetadata: currentCaseMetadata,
                        role: currentRole,
                        userId: currentUserId,
                        approved: true,
                        stats: currentStats
                    })
                }
            );

            if (!response.ok) {
                throw new Error("Server upload failed");
            }

            setStatus(
                "Review result uploaded to server."
            );

            alert(
                "Upload completed successfully."
            );

        } catch (error) {

            console.error(error);

            setStatus(
                "Upload failed. Backend save endpoint is not ready."
            );

            alert(
                "Upload failed. Please check the backend server."
            );
        }
    }
);

loginButton.addEventListener("click", () => {
    const typedUserId = loginUserIdInput.value.trim();

    if (!typedUserId) {
        alert("Please enter a User ID before continuing.");
        return;
    }

    currentUserId = typedUserId;
    currentRole = loginRoleSelect.value || "Sonologist";
    isLoggedIn = true;

    showAppAfterLogin();
});

roleSelect.addEventListener("change", () => {
    currentRole = roleSelect.value || "Sonologist";

    if (currentCaseMetadata) {
        currentCaseMetadata.role = currentRole;
    }

    if (userChip) {
        userChip.innerText = `${currentUserId || "user"} · ${currentRole}`;
    }

    updateCaseSummary(currentCaseMetadata?.status || "Waiting");
    applyRolePermissions();
});

contourToggle.addEventListener("change", () => {
    contourVisible = contourToggle.checked;
    drawImage();
});

maskToggle.addEventListener("change", () => {
    maskVisible = maskToggle.checked;
    drawImage();
});

heatmapToggle.addEventListener("change", () => {
    heatmapVisible = heatmapToggle.checked;
    drawImage();
});

canvas.addEventListener(
    "dblclick",
    (event) => {

        if (windowMode !== "review") {
            return;
        }

        event.preventDefault();
        event.stopPropagation();

        panMode = false;
        isPanning = false;
        isDrawing = false;

        if (annotationMode) {
            canvas.style.cursor =
                "crosshair";
        } else {
            canvas.style.cursor =
                "default";
        }
    }
);

backButton.addEventListener(
    "click",
    async () => {
        if (windowMode !== "review") {
            return;
        }

        await ipcRenderer.invoke("go-back-from-review");
    }
);

canvas.style.display = "none";
updateCaseSummary("Waiting");
updateAnalysisPanel(null);
configureWindowMode();
requireLoginDefaultsForReviewWindow();
applyRolePermissions();