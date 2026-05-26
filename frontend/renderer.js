const axios = require("axios");

const imageInput = document.getElementById("imageInput");
const preview = document.getElementById("preview");

imageInput.addEventListener("change", () => {

    const file = imageInput.files[0];

    preview.src = URL.createObjectURL(file);
});

document.getElementById("predictButton")
.addEventListener("click", async () => {

    const file = imageInput.files[0];

    if (!file) {
        alert("Please select an image");
        return;
    }

    const formData = new FormData();

    formData.append("file", file);

    document.getElementById("status").innerText =
        "Processing...";

    try {

        const response = await axios.post(
            "http://127.0.0.1:8000/predict",
            formData,
            {
                headers: {
                    "Content-Type": "multipart/form-data"
                }
            }
        );

        const base64Image =
            response.data.mask_base64;

        document.getElementById("resultImage").src =
            `data:image/png;base64,${base64Image}`;

        document.getElementById("status").innerText =
            "Prediction completed";

    } catch (error) {

        console.error(error);

        document.getElementById("status").innerText =
            "Prediction failed";
    }
});