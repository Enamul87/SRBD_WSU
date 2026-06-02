from pydantic import BaseModel
from datetime import datetime

import os
import json
import base64
from fastapi import FastAPI, UploadFile, File
from PIL import Image
import io
import numpy as np
import base64
class ReviewUpload(BaseModel):
    image: str
    annotations: list
    contourVisible: bool
    uploadedAt: str
    originalFileName: str = "review_image.png"
app = FastAPI()

@app.get("/")
def home():
    return {"message": "Lesion AI backend is running"}

@app.post("/predict")
async def predict(file: UploadFile = File(...)):
    contents = await file.read()

    image = Image.open(io.BytesIO(contents)).convert("L")
    image = image.resize((256, 256))

    image_array = np.array(image) / 255.0

    mask = (image_array > 0.5).astype(np.uint8) * 255

    mask_image = Image.fromarray(mask)

    buffer = io.BytesIO()
    mask_image.save(buffer, format="PNG")

    mask_base64 = base64.b64encode(buffer.getvalue()).decode("utf-8")

    return {
        "filename": file.filename,
        "processed_width": 256,
        "processed_height": 256,
        "mask_base64": mask_base64
    }

@app.post("/save-review")
async def save_review(review: ReviewUpload):
    root_save_dir = os.path.expanduser("~/Desktop/reviewupload")
    os.makedirs(root_save_dir, exist_ok=True)

    original_name = review.originalFileName or "review_image.png"
    base_name = os.path.splitext(os.path.basename(original_name))[0]

    save_dir = os.path.join(root_save_dir, base_name)
    os.makedirs(save_dir, exist_ok=True)

    original_name = review.originalFileName or "review_image.png"
    base_name = os.path.splitext(os.path.basename(original_name))[0]

    version = 1

    while True:
        version_text = f"ver{version:03d}"

        image_filename = f"{base_name}_{version_text}.png"
        json_filename = f"{base_name}_{version_text}.json"

        image_path = os.path.join(save_dir, image_filename)
        json_path = os.path.join(save_dir, json_filename)

        if not os.path.exists(image_path) and not os.path.exists(json_path):
            break

        version += 1

    image_data = review.image

    if "," in image_data:
        image_data = image_data.split(",", 1)[1]

    image_bytes = base64.b64decode(image_data)

    with open(image_path, "wb") as image_file:
        image_file.write(image_bytes)

    review_metadata = {
        "originalFileName": review.originalFileName,
        "savedImage": image_filename,
        "version": version_text,
        "annotations": review.annotations,
        "contourVisible": review.contourVisible,
        "uploadedAt": review.uploadedAt,
        "savedAt": datetime.now().isoformat()
    }

    with open(json_path, "w", encoding="utf-8") as json_file:
        json.dump(review_metadata, json_file, indent=4)

    return {
        "message": "Review uploaded successfully",
        "folder": save_dir,
        "image": image_filename,
        "metadata": json_filename,
        "version": version_text
    }