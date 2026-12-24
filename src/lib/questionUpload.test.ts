import { describe, expect, it } from 'vitest';
import { questionUploadProblem } from './questionUpload';
const jpg = [255, 216, 255, 224];
const png = [137, 80, 78, 71, 13, 10, 26, 10];
const mp4 = [0, 0, 0, 16, 102, 116, 121, 112, 105, 115, 111, 109];
const file = (name: string, type: string, bytes: number[], size = bytes.length) => ({ name, type, size, slice: () => ({ arrayBuffer: async () => new Uint8Array(bytes).buffer }) }) as File;
describe('shared Admin question upload check', () => {
  it('accepts matching JPG and PNG photos', async () => {
    expect(await questionUploadProblem(file('a.jpg', 'image/jpeg', jpg))).toBeNull();
    expect(await questionUploadProblem(file('a.jpeg', 'image/jpeg', jpg))).toBeNull();
    expect(await questionUploadProblem(file('a.png', 'image/png', png))).toBeNull();
  });
  it('rejects WebP, GIF, mismatched extensions, MIME and contents', async () => {
    for (const f of [file('a.webp', 'image/webp', png), file('a.gif', 'image/gif', png), file('a.jpg', 'image/png', png), file('a.jpg', 'image/jpeg', png), file('a.png', 'image/png', jpg)]) expect(await questionUploadProblem(f)).toMatch(/JPG or PNG/);
  });
  it('accepts valid MP4 only and verifies its container', async () => {
    expect(await questionUploadProblem(file('a.mp4', 'video/mp4', mp4))).toBeNull();
    expect(await questionUploadProblem(file('a.mp4', 'video/mp4', jpg))).toMatch(/valid MP4/);
    expect(await questionUploadProblem(file('a.webm', 'video/webm', mp4))).toMatch(/MP4/);
    expect(await questionUploadProblem(file('a.mp4', 'video/mp4', mp4), true)).toMatch(/JPG or PNG/);
  });
  it('keeps 5 MB inclusive for question media and the Calendar photo limit at 10 MB', async () => {
    expect(await questionUploadProblem(file('a.jpg', 'image/jpeg', jpg, 5 * 1024 * 1024))).toBeNull();
    expect(await questionUploadProblem(file('a.png', 'image/png', png, 5 * 1024 * 1024 + 1))).toMatch(/5 MB/);
    expect(await questionUploadProblem(file('a.mp4', 'video/mp4', mp4, 5 * 1024 * 1024 + 1))).toMatch(/5 MB/);
    expect(await questionUploadProblem(file('a.png', 'image/png', png, 10 * 1024 * 1024), true, 10 * 1024 * 1024)).toBeNull();
  });
});
