from fastapi import FastAPI, UploadFile, File
from PIL import Image
import io
import numpy as np
import base64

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