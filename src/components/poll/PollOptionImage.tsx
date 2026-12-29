import { useState, useRef, useEffect, useCallback, useContext, useId, memo } from 'react';
import { Loader2, Volume2, VolumeX } from 'lucide-react';
import { getOptimizedPollImageSrc, getPollDisplayImageSrc, handlePollImageError, resolvePollMediaUrl } from '@/lib/pollImages';
import { getBrandColor, getImageTreatment } from '@/lib/brandDetection';
import { cardSound, videoSound } from '@/lib/videoSound';
import { enterScreen, VideoPlaybackScopeContext } from '@/lib/videoPlayback';
import { isVideoUrl } from '@/lib/pollVideo';
import { dropVideo, takeVideo, warmVideo } from '@/lib/videoPrefetch';
import { useT } from '@/hooks/useT';

/**
 * Card variant determines image sizing behavior:
 * - hero: object-cover + center (fills card, balanced cropping)
 * - browse: object-cover + center top (preserves top of image)
 * - history: object-contain + dark bg (shows full image, no crop)
 */
type CardVariant = 'hero' | 'browse' | 'history';

interface PollOptionImageProps {
  imageUrl: string | null;
  option: string;
  question: string;
  side: 'A' | 'B';
  className?: string;
  /** Maximum logo size as percentage of container width. Default 65% */
  maxLogoSize?: string;
  /** Show loading spinner */
  showLoader?: boolean;
  draggable?: boolean;
  loading?: 'eager' | 'lazy';
  /** Card type for image treatment. Default 'hero' */
  variant?: CardVariant;
  /** A video to play over the picture; `imageUrl` is then its still frame. */
  videoUrl?: string | null;
  /** Show the sound button on a video. Off where the media sits inside a vote button. */
  soundToggle?: boolean;
  /** Videos of the same question share a group and play together; other questions' videos pause. */
  playGroup?: string;
  /** Follow Home's shared sound choice (the card shows one sound button) instead of this video's own button. */
  followSound?: boolean;
}


/**
 * Unified media component for poll options.
 * - Video URLs: muted autoplay looping video
 * - Logo polls: brand color background + centered logo with object-fit: contain
 * - Photo polls: treatment varies by card variant
 */
function PollOptionImageComponent({
  imageUrl,
  option,
  question,
  side,
  className = '',
  maxLogoSize = '65%',
  showLoader = false,
  draggable = false,
  loading = 'lazy',
  variant = 'hero',
  videoUrl = null,
  soundToggle = true,
  playGroup,
  followSound = false,
}: PollOptionImageProps) {
  const { t } = useT();
  const [loaded, setLoaded] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const instanceId = useId();
  const playbackScope = useContext(VideoPlaybackScopeContext);
  const [unmuted, setUnmuted] = useState(false);
  const [sharedSound, setSharedSound] = useState(() => followSound && cardSound.isOn());
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  // A video given on its own, or (older questions) a video saved in the picture field.
  const pictureIsVideo = isVideoUrl(imageUrl);
  const videoSource = videoUrl || (pictureIsVideo ? imageUrl : null);

  const imgSrc = getPollDisplayImageSrc({
    imageUrl: pictureIsVideo ? null : imageUrl,
    option,
    question,
    side,
  });
  const displayImgSrc = getOptimizedPollImageSrc(imgSrc, {
    width: variant === 'history' ? 520 : 900,
    height: variant === 'history' ? 650 : 1200,
    quality: loading === 'eager' ? 74 : 68,
    resize: variant === 'history' ? 'contain' : 'cover',
  }) || imgSrc;
  const videoSrc = resolvePollMediaUrl(videoSource) || undefined;
  const stillSrc = !pictureIsVideo && imageUrl ? displayImgSrc : null;

  // Lazy-load & autoplay video only when visible
  const observerRef = useRef<IntersectionObserver | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [videoVisible, setVideoVisible] = useState(false);
  // About to come on screen (a card or two below): the file is fetched early so it starts at once.
  const nearObserverRef = useRef<IntersectionObserver | null>(null);
  const [videoNear, setVideoNear] = useState(false);
  const shownRef = useRef(false);
  const usingReadyCopy = useRef(false);
  // The early-fetched copy would not play on this device: stream the original instead.
  const [readyCopyBroken, setReadyCopyBroken] = useState(false);

  const setupObserver = useCallback((node: HTMLDivElement | null) => {
    if (observerRef.current) observerRef.current.disconnect();
    if (nearObserverRef.current) nearObserverRef.current.disconnect();
    if (!node) return;
    containerRef.current = node;
    if (typeof IntersectionObserver === 'undefined') { setVideoVisible(true); return; }
    observerRef.current = new IntersectionObserver(
      ([entry]) => setVideoVisible(entry.isIntersecting),
      { threshold: 0.25 }
    );
    observerRef.current.observe(node);
    nearObserverRef.current = new IntersectionObserver(
      ([entry]) => setVideoNear(entry.isIntersecting),
      { rootMargin: '0px 0px 1200px 0px' }
    );
    nearObserverRef.current.observe(node);
  }, []);

  useEffect(() => {
    if (videoVisible) shownRef.current = true;
    else if (videoNear && videoSrc && !shownRef.current && !readyCopyBroken && !videoFailed) warmVideo(videoSrc);
  }, [videoNear, videoVisible, videoSrc, readyCopyBroken, videoFailed]);

  // On screen: load and play, muted and inline (the iPhone app needs both set on the element itself).
  // Off screen: pause and let go of the file, so only what is being watched uses the phone's video decoder.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoSrc || videoFailed || !videoVisible) return;
    video.defaultMuted = true;
    video.muted = true;
    video.setAttribute('muted', '');
    // Starts silent unless the person already turned sound on for the feed. If the browser refuses
    // sound without a fresh tap, keep playing silently and show sound as off so one tap brings it back.
    const start = () => {
      video.muted = !(followSound && cardSound.isOn());
      try {
        const started = video.play();
        if (started && typeof started.catch === 'function') started.catch((err: unknown) => {
          if (video.muted || (err as { name?: string })?.name !== 'NotAllowedError') return;
          video.muted = true;
          cardSound.set(false);
          const again = video.play();
          if (again && typeof again.catch === 'function') again.catch(() => {});
        });
      } catch { /* still stays */ }
    };
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    const ready = readyCopyBroken ? null : takeVideo(videoSrc);
    usingReadyCopy.current = Boolean(ready);
    video.src = ready ? ready.src : videoSrc;
    // A ready copy that has shown nothing after a moment gives way to the original file.
    const stalled = ready ? setTimeout(() => { if (video.readyState < 1) { dropVideo(videoSrc); setReadyCopyBroken(true); } }, 2500) : undefined;
    const leave = enterScreen({
      group: playGroup || instanceId,
      scope: playbackScope,
      // Refused autoplay (for example Low Power Mode) simply leaves the still picture showing.
      play: start,
      pause: () => { try { video.pause(); } catch { /* nothing playing */ } },
    });
    return () => {
      leave();
      if (stalled) clearTimeout(stalled);
      ready?.release();
      usingReadyCopy.current = false;
      setVideoReady(false);
      video.removeAttribute('src');
      try { video.load(); } catch { /* nothing to release */ }
    };
  }, [videoVisible, videoSrc, videoFailed, playGroup, instanceId, followSound, playbackScope, readyCopyBroken]);

  // Home's shared sound switch: applied straight to the element inside the tap, which iPhone requires for sound.
  useEffect(() => {
    if (!followSound) return;
    setSharedSound(cardSound.isOn());
    return cardSound.subscribe((on) => {
      setSharedSound(on);
      const video = videoRef.current;
      if (!video) return;
      video.muted = !on;
      if (on && !video.paused) {
        video.volume = 1;
        const p = video.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    });
  }, [followSound]);

  useEffect(() => () => { observerRef.current?.disconnect(); nearObserverRef.current?.disconnect(); }, []);

  // Subscribe to global sound controller — only one video unmuted at a time
  useEffect(() => {
    return videoSound.subscribe((activeId) => {
      if (activeId !== instanceId && unmuted) {
        setUnmuted(false);
      }
    }) as any;
  }, [instanceId, unmuted]);

  // When user scrolls away, mute this video
  useEffect(() => {
    if (!videoVisible && unmuted) {
      setUnmuted(false);
      if (videoSound.getActive() === instanceId) videoSound.setActive(null);
    }
  }, [videoVisible, unmuted, instanceId]);

  const toggleSound = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setUnmuted((prev) => {
      const next = !prev;
      videoSound.setActive(next ? instanceId : null);
      // Must call play() inside the user gesture for iOS/Safari to allow audio
      const v = videoRef.current;
      if (v) {
        v.muted = !next;
        if (next) {
          v.volume = 1;
          const p = v.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      }
      return next;
    });
  }, [instanceId]);

  // Video treatment: the still picture sits underneath, the video fades in over it once it is playing.
  if (videoSource) {
    const videoStyles: Record<CardVariant, { objectFit: string; objectPosition: string }> = {
      hero: { objectFit: 'cover', objectPosition: 'center' },
      browse: { objectFit: 'cover', objectPosition: 'center' },
      history: { objectFit: 'contain', objectPosition: 'center' },
    };
    const style = videoStyles[variant];
    const playing = videoReady && !videoFailed;

    return (
      <div
        ref={setupObserver}
        data-video-state={videoFailed ? 'still' : playing ? 'playing' : 'loading'}
        className={`w-full h-full relative bg-muted ${className}`}
        style={variant === 'history' ? { backgroundColor: 'hsl(var(--muted))' } : undefined}
      >
        {stillSrc && (
          <img
            src={stillSrc}
            alt={option}
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{ objectFit: style.objectFit as any, objectPosition: style.objectPosition }}
            onError={(e) => handlePollImageError(e, { option, question, side })}
            draggable={draggable}
            loading={loading}
            decoding="async"
            data-original-src={imgSrc || undefined}
          />
        )}
        {showLoader && !stillSrc && !playing && !videoFailed && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/20">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}
        {!videoFailed && (
          <video
            ref={videoRef}
            className={`absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-300 ${playing ? 'opacity-100' : 'opacity-0'}`}
            style={{
              objectFit: style.objectFit as any,
              objectPosition: style.objectPosition,
            }}
            loop
            muted={!(followSound ? sharedSound : unmuted)}
            playsInline
            preload="metadata"
            disablePictureInPicture
            disableRemotePlayback
            onPlaying={() => setVideoReady(true)}
            onError={() => {
              if (!videoRef.current?.getAttribute('src')) return;
              if (usingReadyCopy.current && videoSrc) { dropVideo(videoSrc); setReadyCopyBroken(true); } else setVideoFailed(true);
            }}
            draggable={draggable}
          />
        )}
        {soundToggle && !videoFailed && variant !== 'history' && (
          <button
            type="button"
            onClick={toggleSound as any}
            onTouchEnd={toggleSound as any}
            aria-label={unmuted ? t('Mute video') : t('Unmute video')}
            className="absolute bottom-2 right-2 z-10 h-9 w-9 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center active:scale-90 transition-transform"
          >
            {unmuted ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        )}
      </div>
    );
  }

  const treatment = getImageTreatment(option, imageUrl);
  const brandColor = getBrandColor(option);

  if (treatment === 'logo' && imgSrc) {
    // Logo treatment is the same for all variants — centered on brand color
    const logoBg = brandColor || (variant === 'history' ? '#f1f5f9' : '#1a1a1a');
    return (
      <div
        className={`w-full h-full flex items-center justify-center ${className}`}
        style={{ backgroundColor: logoBg }}
      >
        {showLoader && !loaded && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-white/40" />
          </div>
        )}
        <img
          src={displayImgSrc}
          alt={option}
          className="pointer-events-none transition-opacity duration-300"
          style={{
            objectFit: 'contain',
            maxWidth: maxLogoSize,
            maxHeight: maxLogoSize,
            opacity: showLoader && !loaded ? 0 : 1,
          }}
          onLoad={() => setLoaded(true)}
          onError={(e) => handlePollImageError(e, { option, question, side })}
          draggable={draggable}
          loading={loading}
          decoding="async"
          data-original-src={imgSrc || undefined}
          {...(loading === 'eager' ? { fetchpriority: 'high' as any } : {})}
        />
      </div>
    );
  }

  // Photo treatment — varies by card variant
  const photoStyles: Record<CardVariant, { objectFit: string; objectPosition: string; bg: string }> = {
    hero: { objectFit: 'cover', objectPosition: 'center', bg: 'bg-muted' },
    browse: { objectFit: 'cover', objectPosition: 'center', bg: 'bg-muted' },
    history: { objectFit: 'contain', objectPosition: 'center', bg: 'bg-muted' },
  };

  const style = photoStyles[variant];

  return (
    <div
      className={`w-full h-full relative ${className}`}
      style={variant === 'history' ? { backgroundColor: 'hsl(var(--muted))' } : undefined}
    >
      {showLoader && !loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}
      <img
        src={displayImgSrc || undefined}
        alt={option}
        className={`w-full h-full ${style.bg} pointer-events-none transition-opacity duration-300 ${
          showLoader && !loaded ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          objectFit: style.objectFit as any,
          objectPosition: style.objectPosition,
        }}
        onLoad={() => setLoaded(true)}
        onError={(e) => handlePollImageError(e, { option, question, side })}
        draggable={draggable}
        loading={loading}
        decoding="async"
        data-original-src={imgSrc || undefined}
        {...(loading === 'eager' ? { fetchpriority: 'high' as any } : {})}
      />
    </div>
  );
}

const PollOptionImage = memo(PollOptionImageComponent);
export default PollOptionImage;