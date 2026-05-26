# Aragon.ai Photo Upload & Validation System

A full-stack AI-style image onboarding system built for the Aragon.ai technical assessment.

## Features

### Frontend
- Drag & drop image uploads
- Multiple image uploads
- Real-time upload states
- Accepted / Rejected image sections
- Image previews
- Responsive modern UI
- Framer Motion animations

### Backend
- REST API with Express + TypeScript
- Cloudflare R2 object storage
- Image upload handling with Multer
- Image validation pipeline
- Blur detection
- Resolution validation
- File type validation
- Duplicate image checks

---

# Tech Stack

## Frontend
- React
- TypeScript
- Vite
- Axios
- Framer Motion
- TailwindCSS

## Backend
- Node.js
- Express
- TypeScript
- Multer
- Sharp
- AWS S3 SDK
- Cloudflare R2

---

# API Endpoints

## Upload Image
POST `/images`

Uploads and validates an image.

---

## Get All Images
GET `/images`

Returns all uploaded images.

---

## Delete Image
DELETE `/images/:id`

Deletes an uploaded image.

---

# Supported Formats

- JPEG
- JPG
- PNG
- HEIC
- HEIF

---

# Validations Implemented

- Unsupported file type rejection
- Minimum resolution validation
- Blur detection
- Duplicate image detection

---

# Setup

## Backend

```bash
cd Backend
npm install
