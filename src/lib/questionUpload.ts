import { isVideoFile, videoFileProblem } from '@/lib/pollVideo';

export const PHOTO_ACCEPT = '.jpg,.jpeg,.png,image/jpeg,image/png';
export const QUESTION_MEDIA_ACCEPT = `${PHOTO_ACCEPT},.mp4,video/mp4`;
const PHOTO_ERROR = 'Use a JPG or PNG photo with matching file contents and extension.';

/** Shared Admin check: extension, MIME type, actual bytes, and the existing size limit. */
export async function questionUploadProblem(file: File, photosOnly = false, maxPhotoBytes = 5 * 1024 * 1024): Promise<string | null> {
  const video = isVideoFile(file);
  if (video && photosOnly) return PHOTO_ERROR;
  if (video) {
    const problem = videoFileProblem(file);
    if (problem) return problem;
  } else {
    const jpeg = /\.jpe?g$/i.test(file.name) && file.type === 'image/jpeg';
    const png = /\.png$/i.test(file.name) && file.type === 'image/png';
    if (!jpeg && !png) return PHOTO_ERROR;
    if (file.size > maxPhotoBytes) return `This photo is too large. The limit is ${maxPhotoBytes / (1024 * 1024)} MB.`;
  }
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (video) return bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp' ? null : 'Use a valid MP4 video with matching file contents and extension.';
  if (file.type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? null : PHOTO_ERROR;
  return [137, 80, 78, 71, 13, 10, 26, 10].every((value, i) => bytes[i] === value) ? null : PHOTO_ERROR;
}
