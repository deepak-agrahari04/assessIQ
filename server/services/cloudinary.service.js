import { v2 as cloudinary } from "cloudinary";
import fs from "fs";
import path from "path";

const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME || "";
const API_KEY = process.env.CLOUDINARY_API_KEY || "";
const API_SECRET = process.env.CLOUDINARY_API_SECRET || "";

const isCloudinaryConfigured = Boolean(CLOUD_NAME && API_KEY && API_SECRET);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: CLOUD_NAME,
    api_key: API_KEY,
    api_secret: API_SECRET,
  });
}

/**
 * Uploads a webcam snapshot JPEG buffer to Cloudinary (or local /uploads/snapshots fallback if env vars are not set).
 * @param {Buffer} buffer
 * @param {string} attemptId
 * @returns {Promise<{ url: string, publicId: string, provider: string }>}
 */
export async function uploadProctoringSnapshot(buffer, attemptId) {
  const filename = `snapshot_${attemptId}_${Date.now()}`;

  if (isCloudinaryConfigured) {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: `interviewiq/proctoring/${attemptId}`,
          public_id: filename,
          resource_type: "image",
          format: "jpg",
        },
        (error, result) => {
          if (error) return reject(error);
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            provider: "cloudinary",
          });
        }
      );
      uploadStream.end(buffer);
    });
  }

  // Graceful local fallback when Cloudinary keys are not yet configured
  const uploadDir = path.resolve(process.cwd(), "uploads", "snapshots");
  fs.mkdirSync(uploadDir, { recursive: true });
  const filePath = path.join(uploadDir, `${filename}.jpg`);
  fs.writeFileSync(filePath, buffer);

  const port = process.env.PORT || 8000;
  return {
    url: `${process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`}/uploads/snapshots/${filename}.jpg`,
    publicId: filename,
    provider: "local",
  };
}

/**
 * Uploads an AI interview webcam snapshot JPEG buffer to Cloudinary (or local fallback).
 * @param {Buffer} buffer
 * @param {string} sessionId
 * @returns {Promise<{ url: string, publicId: string, provider: string }>}
 */
export async function uploadInterviewSnapshot(buffer, sessionId) {
  const filename = `interview_${sessionId}_${Date.now()}`;

  if (isCloudinaryConfigured) {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: `interviewiq/ai-interviews/${sessionId}`,
          public_id: filename,
          resource_type: "image",
          format: "jpg",
        },
        (error, result) => {
          if (error) return reject(error);
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            provider: "cloudinary",
          });
        }
      );
      uploadStream.end(buffer);
    });
  }

  const uploadDir = path.resolve(process.cwd(), "uploads", "interview-snapshots");
  fs.mkdirSync(uploadDir, { recursive: true });
  const filePath = path.join(uploadDir, `${filename}.jpg`);
  fs.writeFileSync(filePath, buffer);

  const port = process.env.PORT || 8000;
  return {
    url: `${process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`}/uploads/interview-snapshots/${filename}.jpg`,
    publicId: filename,
    provider: "local",
  };
}
