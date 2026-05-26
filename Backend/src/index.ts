import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";
import sharp from "sharp";

import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";

import { v4 as uuid } from "uuid";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const s3 = new S3Client({
  region: "us-east-1",
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
  },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

type UploadedImage = {
  id: string;
  key: string;
  originalName: string;
  mimeType: string;
  size: number;
  width: number;
  height: number;
  status: "ACCEPTED" | "REJECTED";
  rejectionReason?: string;
  uploadedAt: string;
};

const images: UploadedImage[] = [];

const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/heic",
  "image/heif",
];

app.get("/health", async (_, res) => {
  return res.json({
    success: true,
    message: "Server running",
  });
});

// Upload Image
app.post("/images", upload.single("image"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    const file = req.file;

    // MIME TYPE VALIDATION
    if (!allowedMimeTypes.includes(file.mimetype)) {
      return res.status(400).json({
        success: false,
        message: "Unsupported file type",
      });
    }

    // IMAGE METADATA
    const metadata = await sharp(file.buffer).metadata();

    const width = metadata.width || 0;
    const height = metadata.height || 0;

    // RESOLUTION VALIDATION
    if (width < 512 || height < 512) {
      return res.status(400).json({
        success: false,
        message: "Image resolution too small",
      });
    }

    // SIMPLE BLUR CHECK
    const stats = await sharp(file.buffer).stats();

    const sharpness = stats.channels?.[0]?.stdev || 0;

    if (sharpness < 15) {
      return res.status(400).json({
        success: false,
        message: "Image appears blurry",
      });
    }

    // SIMPLE DUPLICATE CHECK
    const duplicate = images.find(
      (img) =>
        img.size === file.size && img.width === width && img.height === height,
    );

    if (duplicate) {
      return res.status(400).json({
        success: false,
        message: "Similar image already uploaded",
      });
    }

    const key = `${uuid()}-${file.originalname}`;

    await s3.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
      }),
    );

    const image: UploadedImage = {
      id: uuid(),
      key,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      width,
      height,
      status: "ACCEPTED",
      uploadedAt: new Date().toISOString(),
    };

    images.push(image);

    return res.status(201).json({
      success: true,
      message: "Image uploaded successfully",
      data: image,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Upload failed",
    });
  }
});

// Get All Images
app.get("/images", async (_, res) => {
  try {
    return res.json({
      success: true,
      count: images.length,
      data: images,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch images",
    });
  }
});

// Verify Image
app.post("/images/:id/verify", async (req, res) => {
  try {
    const { id } = req.params;

    const image = images.find((img) => img.id === id);

    if (!image) {
      return res.status(404).json({
        success: false,
        message: "Image not found",
      });
    }

    return res.json({
      success: true,
      message: "Image verified successfully",
      data: image,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Verification failed",
    });
  }
});

// Delete Image
app.delete("/images/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const imageIndex = images.findIndex((img) => img.id === id);

    if (imageIndex === -1) {
      return res.status(404).json({
        success: false,
        message: "Image not found",
      });
    }

    const image = images[imageIndex];

    await s3.send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: image.key,
      }),
    );

    images.splice(imageIndex, 1);

    return res.json({
      success: true,
      message: "Image deleted successfully",
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Delete failed",
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
