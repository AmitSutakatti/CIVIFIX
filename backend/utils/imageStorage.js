import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import ImageKit from 'imagekit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const publicKey = process.env.IMAGEKIT_PUBLIC_KEY?.trim();
const privateKey = process.env.IMAGEKIT_PRIVATE_KEY?.trim();
const urlEndpoint = process.env.IMAGEKIT_URL_ENDPOINT?.trim();

export const isImageKitConfigured = () =>
  Boolean(
    publicKey &&
      privateKey &&
      urlEndpoint &&
      !publicKey.includes('YOUR_') &&
      !privateKey.includes('YOUR_')
  );

let imagekitClient = null;
const getImageKit = () => {
  if (!isImageKitConfigured()) return null;
  if (!imagekitClient) {
    imagekitClient = new ImageKit({ publicKey, privateKey, urlEndpoint });
  }
  return imagekitClient;
};

const uniqueName = (originalName = 'file') => {
  const ext = path.extname(originalName) || '';
  const safe = path.basename(originalName, ext).replace(/[^\w.-]+/g, '_').slice(0, 40);
  return `${safe}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
};

export const saveUpload = async (file, folder = '') => {
  if (!file) return null;

  const kit = getImageKit();
  if (!kit) {
    throw new Error('ImageKit must be configured before uploading images.');
  }
  if (!file.buffer) {
    throw new Error('Image upload requires an in-memory file buffer.');
  }

  let result;
  try {
    result = await kit.upload({
      file: file.buffer.toString('base64'),
      fileName: uniqueName(file.originalname),
      folder: `/civicfix/${folder || 'uploads'}`,
      useUniqueFileName: true,
    });
  } catch (error) {
    console.error('[ImageKit] Upload failed:', error.message);
    throw new Error('ImageKit upload failed. Please try again later.');
  }

  const url = result.url || result.data?.url;
  if (!url) {
    throw new Error('ImageKit did not return a URL for the uploaded image.');
  }

  const publicId = result.fileId || result.data?.fileId;
  return { url, publicId: publicId || null, originalName: file.originalname };
};

export const saveUploads = async (files = [], folder = '') => {
  const stored = [];
  for (const file of files) {
    const item = await saveUpload(file, folder);
    if (item) stored.push(item);
  }
  return stored;
};
