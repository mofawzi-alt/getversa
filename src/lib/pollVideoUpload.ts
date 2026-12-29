import { supabase } from '@/integrations/supabase/client';
import { questionUploadProblem } from '@/lib/questionUpload';

const UNREADABLE = "This video couldn't be read. Use an MP4 (H.264) file.";

/** A JPG still frame from the start of a video file, at most `maxSide` pixels on its longer side. */
export function captureStill(file: Blob, maxSide = 1280): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    let settled = false;
    const finish = (run: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.onerror = video.onloadeddata = video.onseeked = null;
      video.removeAttribute('src');
      try { video.load(); } catch { /* nothing to release */ }
      URL.revokeObjectURL(url);
      run();
    };
    const fail = () => finish(() => reject(new Error(UNREADABLE)));
    const timer = setTimeout(fail, 15000);
    const draw = () => {
      if (!video.videoWidth || !video.videoHeight) return fail();
      const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext('2d');
      if (!context) return fail();
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => (blob ? finish(() => resolve(blob)) : fail()), 'image/jpeg', 0.85);
    };
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.onerror = fail;
    video.onseeked = draw;
    video.onloadeddata = () => {
      const at = Math.min(0.1, (video.duration || 1) / 2);
      if (Math.abs(video.currentTime - at) < 0.001) draw(); else video.currentTime = at;
    };
    video.src = url;
  });
}

/**
 * Saves a question video and its still frame. The video goes to the videos store (MP4, 5 MB at most,
 * also enforced there); the still is a JPG beside the question photos. Throws with a message to show.
 */
export async function uploadQuestionVideo(file: File): Promise<{ videoUrl: string; stillUrl: string }> {
  const problem = await questionUploadProblem(file);
  if (problem) throw new Error(problem);
  const still = await captureStill(file);
  const id = crypto.randomUUID();
  const video = await supabase.storage.from('poll-videos').upload(`polls/${id}.mp4`, file, { contentType: 'video/mp4', cacheControl: '31536000' });
  if (video.error) throw new Error(`The video could not be saved: ${video.error.message}`);
  const picture = await supabase.storage.from('poll-images').upload(`polls/${id}-still.jpg`, still, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (picture.error) throw new Error(`The video's still picture could not be saved: ${picture.error.message}`);
  return {
    videoUrl: supabase.storage.from('poll-videos').getPublicUrl(`polls/${id}.mp4`).data.publicUrl,
    stillUrl: supabase.storage.from('poll-images').getPublicUrl(`polls/${id}-still.jpg`).data.publicUrl,
  };
}
