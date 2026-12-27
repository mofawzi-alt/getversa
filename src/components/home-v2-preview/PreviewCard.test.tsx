import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PreviewCard from './PreviewCard';
import { previewPolls, type PreviewFormat } from './previewData';
import { resetVoteHintForTests } from '@/lib/voteGesture';

const feedback = vi.hoisted(() => ({ haptic: vi.fn(), sound: vi.fn() }));
vi.mock('@/lib/haptics', () => ({ hapticVote: feedback.haptic }));
vi.mock('@/lib/sounds', () => ({ playSwipeSound: feedback.sound }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null, profile: null }) }));
vi.mock('./PreviewShare', () => ({ default: () => null }));
vi.mock('@/components/poll/ShareButton', () => ({ default: () => null }));
vi.mock('@/hooks/useGenderSplitTeaser', () => ({ useGenderSplitTeaser: () => ({ data: null }) }));

function mount(format: PreviewFormat = 'compare', extra = {}) {
  const onVote = vi.fn();
  const view = render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <PreviewCard poll={{ ...previewPolls[0], format }} lang="en" t={(s, v) => s.replace(/\{(\w+)\}/g, (m, k) => String(v?.[k] ?? m))} revealed={false}
      onVote={onVote} onSkip={vi.fn()} onReveal={vi.fn()} onImmersive={vi.fn()} {...extra} />
  </QueryClientProvider></MemoryRouter>);
  const card = view.getByRole('article');
  return { ...view, card, onVote };
}
function touch(element: HTMLElement, type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x: number, y: number) {
  const point = { identifier: 1, clientX: x, clientY: y, target: element };
  const lifted = type === 'touchEnd' || type === 'touchCancel';
  fireEvent[type](element, { touches: lifted ? [] : [point], changedTouches: [point] });
}
beforeEach(() => vi.clearAllMocks());

describe('Home answer gestures and feedback', () => {
  it('moves and tilts the whole card with a sideways finger drag, then settles on lift', () => {
    const { card, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 250, 154);
    expect(card.style.transform).toBe('translate3d(60px, 0px, 0px) rotate(3deg)');
    expect(onVote).not.toHaveBeenCalled();
    touch(card, 'touchEnd', 250, 154);
    expect(card.style.transform).toBe('');
    expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, 'B');
  });
  it('does not move the card during vertical scrolling, and settles a cancelled drag without voting', () => {
    const { card, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 192, 200);
    expect(card.style.transform).toBe('');
    touch(card, 'touchEnd', 192, 200);
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 130, 152);
    expect(card.style.transform).toContain('translate3d(-60px');
    touch(card, 'touchCancel', 130, 152);
    expect(card.style.transform).toBe('');
    expect(onVote).not.toHaveBeenCalled();
  });
  for (const format of ['compare', 'editorial', 'video', 'type'] as PreviewFormat[]) {
    it(`never answers on finger contact; a ${format} tap answers once when the finger lifts`, () => {
      const { getByRole, onVote } = mount(format);
      const option = getByRole('button', { name: previewPolls[0].optionB.en });
      touch(option, 'touchStart', 100, 150);
      expect(onVote).not.toHaveBeenCalled();
      touch(option, 'touchEnd', 102, 151);
      // The click iOS fires after the touch must not count a second time.
      fireEvent.click(option, { detail: 1 });
      expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, 'B');
      expect(feedback.haptic).toHaveBeenCalledTimes(1);
    });
    for (const [dx, choice] of [[-50, 'A'], [50, 'B']] as const) {
      it(`selects ${choice} once for a 50px swipe that starts on a ${format} answer button`, () => {
        const { getByRole, onVote } = mount(format);
        const option = getByRole('button', { name: previewPolls[0].optionB.en });
        touch(option, 'touchStart', 190, 150);
        touch(option, 'touchMove', 190 + dx / 2, 153);
        touch(option, 'touchEnd', 190 + dx, 156);
        fireEvent.click(option, { detail: 1 });
        expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, choice);
        expect(feedback.haptic).toHaveBeenCalledTimes(1);
      });
    }
  }
  it('keeps mouse clicks and keyboard activation available', () => {
    const { getByRole, onVote } = mount();
    const option = getByRole('button', { name: previewPolls[0].optionA.en });
    fireEvent.click(option, { detail: 1 });
    expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, 'A');
    onVote.mockClear();
    fireEvent.click(option, { detail: 0 });
    expect(onVote).toHaveBeenCalledExactlyOnceWith(previewPolls[0].id, 'A');
  });
  it('blocks browser takeover only for horizontal movement', () => {
    const { card } = mount();
    touch(card, 'touchStart', 190, 150);
    const point = { identifier: 1, clientX: 160, clientY: 152 };
    const move = new Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperty(move, 'touches', { value: [point] });
    fireEvent(card, move);
    expect(move.defaultPrevented).toBe(true);
  });
  it('keeps Share usable after a touch', () => {
    const { getByRole } = mount();
    const option = getByRole('button', { name: previewPolls[0].optionA.en });
    touch(option, 'touchStart', 100, 150);
    touch(option, 'touchEnd', 100, 150);
    const share = getByRole('button', { name: /^Share$/ });
    fireEvent.click(share, { detail: 1 });
    expect(share.getAttribute('aria-expanded')).toBe('true');
  });
  it('has touch-action pan-y on the swipe card', () => {
    expect(mount().card.style.touchAction).toBe('pan-y');
  });
  it('does not vote or vibrate during vertical scrolling, even if the finger drifts sideways', () => {
    const { card, getByRole, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 192, 180);
    touch(card, 'touchMove', 260, 300);
    touch(card, 'touchEnd', 320, 310);
    fireEvent.click(getByRole('button', { name: previewPolls[0].optionA.en }), { detail: 1 });
    expect(onVote).not.toHaveBeenCalled();
    expect(feedback.haptic).not.toHaveBeenCalled();
  });
  it('does not vote when the system cancels the touch', () => {
    const { card, getByRole, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 130, 150);
    touch(card, 'touchCancel', 100, 150);
    fireEvent.click(getByRole('button', { name: previewPolls[0].optionA.en }), { detail: 1 });
    expect(onVote).not.toHaveBeenCalled();
  });
  it('does not vote for a short horizontal drag', () => {
    const { card, getByRole, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchMove', 170, 150);
    touch(card, 'touchEnd', 150, 150);
    fireEvent.click(getByRole('button', { name: previewPolls[0].optionA.en }), { detail: 1 });
    expect(onVote).not.toHaveBeenCalled();
  });
  it('does not answer when a tap lands on the card outside both answers', () => {
    const { card, onVote } = mount();
    touch(card, 'touchStart', 190, 150);
    touch(card, 'touchEnd', 190, 150);
    expect(onVote).not.toHaveBeenCalled();
  });
  it('shows the one-time hint on the first card only, and hides it on the first answer', () => {
    window.localStorage.clear();
    resetVoteHintForTests();
    const first = mount();
    expect(first.getByTestId('vote-hint').textContent).toContain('Swipe or tap to choose');
    const option = first.getByRole('button', { name: previewPolls[0].optionA.en });
    touch(option, 'touchStart', 100, 150);
    touch(option, 'touchEnd', 100, 150);
    expect(first.queryByTestId('vote-hint')).toBeNull();
    first.unmount();
    resetVoteHintForTests(); // a later visit: the device already remembers the hint
    expect(mount().queryByTestId('vote-hint')).toBeNull();
  });
  for (const extra of [{ pending: true }, { revealed: true }]) {
    it(`ignores selection when ${Object.keys(extra)[0]}`, () => {
      const { card, onVote } = mount('compare', extra);
      touch(card, 'touchStart', 190, 150);
      touch(card, 'touchMove', 120, 150);
      touch(card, 'touchEnd', 50, 150);
      expect(onVote).not.toHaveBeenCalled();
      expect(feedback.haptic).not.toHaveBeenCalled();
    });
  }
});

describe('Home video questions', () => {
  it('plays a full-card video muted, inline and looping over its still, and choosing works like a photo question', () => {
    const { container, getAllByRole, onVote } = mount('video', { poll: { ...previewPolls[0], format: 'video', video: 'https://x/full.mp4', heroImage: 'https://x/still.jpg' } });
    const video = container.querySelector('video')!;
    expect(video.getAttribute('src')).toBe('https://x/full.mp4');
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.hasAttribute('playsinline')).toBe(true);
    expect(container.querySelector('[data-testid="card-video-full"] img')?.getAttribute('src')).toBe('https://x/still.jpg');
    expect(container.querySelector('[data-testid="card-video-full"] button')).toBeNull();
    fireEvent.click(getAllByRole('button').find(button => button.getAttribute('data-vote-side') === 'B')!);
    expect(onVote).toHaveBeenCalledTimes(1);
    expect(onVote).toHaveBeenCalledWith(previewPolls[0].id, 'B');
  });
  it('labels only a full-card video presented by an AI host', () => {
    const hosted = mount('video', { poll: { ...previewPolls[0], format: 'video', video: 'https://x/full.mp4', heroImage: 'https://x/still.jpg', aiHost: true } });
    expect(hosted.getByTestId('ai-host-label')).toHaveTextContent('AI host');
    hosted.unmount();
    const ordinary = mount('video', { poll: { ...previewPolls[0], format: 'video', video: 'https://x/full.mp4', heroImage: 'https://x/still.jpg' } });
    expect(ordinary.queryByTestId('ai-host-label')).toBeNull();
  });
  it('shows one sound button that starts muted, stays on for the next video question, and plays both option sounds together', async () => {
    const { cardSound } = await import('@/lib/videoSound');
    cardSound.set(false);
    const first = mount('compare', { poll: { ...previewPolls[0], format: 'compare', videoA: 'https://x/a.mp4', videoB: 'https://x/b.mp4' } });
    const buttons = first.container.querySelectorAll('[data-testid="card-sound"]');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].getAttribute('aria-label')).toBe('Unmute video');
    const videos = () => Array.from(first.container.querySelectorAll('video'));
    expect(videos().map(v => v.muted)).toEqual([true, true]);
    fireEvent.click(buttons[0]);
    expect(videos().map(v => v.muted)).toEqual([false, false]);
    expect(buttons[0].getAttribute('aria-label')).toBe('Mute video');
    expect(first.onVote).not.toHaveBeenCalled();
    first.unmount();
    // The next video question starts with sound, without another tap.
    const next = mount('video', { poll: { ...previewPolls[1], format: 'video', video: 'https://x/full.mp4' } });
    expect(next.container.querySelector('video')!.muted).toBe(false);
    fireEvent.click(next.container.querySelector('[data-testid="card-sound"]')!);
    expect(next.container.querySelector('video')!.muted).toBe(true);
    next.unmount();
    expect(mount('compare').container.querySelector('[data-testid="card-sound"]')).toBeNull();
  });
  it('keeps the still picture and drops the video when the video fails to load', () => {
    const { container } = mount('video', { poll: { ...previewPolls[0], format: 'video', video: 'https://x/broken.mp4', heroImage: 'https://x/still.jpg' } });
    fireEvent.error(container.querySelector('video')!);
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('[data-video-state="still"] img')?.getAttribute('src')).toBe('https://x/still.jpg');
  });
  it('plays one video per option on a side-by-side card and leaves photo cards as plain pictures', () => {
    const sides = mount('compare', { poll: { ...previewPolls[0], format: 'compare', videoA: 'https://x/a.mp4' } });
    expect(sides.container.querySelectorAll('video')).toHaveLength(1);
    expect(sides.container.querySelector('[data-testid="card-video-A"] video')).not.toBeNull();
    sides.unmount();
    expect(mount('compare').container.querySelector('video')).toBeNull();
  });
});

describe('Home card layouts', () => {
  for (const lang of ['en', 'ar'] as const) {
    for (const immersive of [false, true]) {
      it(`keeps Live Ask identity out of the ${lang} ${immersive ? 'full-screen' : 'feed'} card`, () => {
        const releasedAt = new Date(Date.now() - 3 * 3600_000).toISOString();
        const view = mount('live', { lang, immersive,
          t: (key: string) => lang === 'ar' && key === 'Live Ask' ? 'سؤال مباشر' : key,
          poll: { ...previewPolls[0], format: 'live', sourceKind: 'live', releasedAt,
            author: { en: 'Private Asker · Private City', ar: 'Private Asker · Private City' } },
        });
        const head = view.container.querySelector('.v2-card-head')!;
        expect(head.textContent).toMatch(lang === 'ar' ? /^سؤال مباشر · / : /^Live Ask · /);
        expect(head.querySelector('time')?.getAttribute('dateTime')).toBe(releasedAt);
        expect(head.textContent).not.toContain(previewPolls[0].category[lang]);
        expect(view.card.textContent).not.toContain('Private Asker');
        expect(view.card.textContent).not.toContain('Private City');
        expect(view.container.querySelectorAll('.v2-card-head img')).toHaveLength(1);
        view.unmount();
      });
    }
  }
  it('shows a small header with Versa, the category and how long ago, and the question outside the picture', () => {
    const released = new Date(Date.now() - 3 * 3600_000).toISOString();
    for (const format of ['compare', 'editorial', 'video', 'type'] as PreviewFormat[]) {
      const view = mount(format, { poll: { ...previewPolls[0], format, releasedAt: released } });
      const head = view.container.querySelector('.v2-card-head')!;
      expect(head.textContent).toContain('Versa');
      expect(head.textContent).toContain(previewPolls[0].category.en);
      expect(head.querySelector('time')?.textContent).toMatch(/3\s?h/);
      const heading = view.getByRole('heading', { level: 2 });
      expect(heading.textContent).toBe(previewPolls[0].question.en);
      expect(heading.closest('.v2-stage')).toBeNull();
      view.unmount();
    }
  });
  it('an older question shows today’s picks instead of its age, or nothing', () => {
    const old = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const busy = mount('compare', { poll: { ...previewPolls[0], format: 'compare', releasedAt: old, picksToday: 12 } });
    const head = busy.container.querySelector('.v2-card-head')!;
    expect(head.querySelector('time')).toBeNull();
    expect(head.textContent).toContain('12 picks today');
    busy.unmount();
    const quiet = mount('compare', { poll: { ...previewPolls[0], format: 'compare', releasedAt: old } });
    expect(quiet.container.querySelector('.v2-card-head p')!.textContent).toBe(`Versa · ${previewPolls[0].category.en}`);
  });
  it('keeps votes, skip, like and share on one meta line, and merges the standing with the sign-in prompt after a pick', () => {
    const before = mount('compare');
    const meta = before.container.querySelector('.v2-meta')!;
    expect(before.container.querySelectorAll('.v2-card-footer > *')).toHaveLength(1);
    const skip = meta.querySelector('[data-testid="card-skip"]')!;
    expect([...skip.querySelectorAll('button')].map(b => b.getAttribute('aria-label'))).toEqual(['Skip', 'Skip & view results']);
    expect(skip.textContent).toBe('');
    before.unmount();
    const after = mount('compare', { poll: { ...previewPolls[0], format: 'compare', sourceKind: 'poll', evidenceKind: 'recorded', votes: 12, votesA: 8, votesB: 4, percentA: 67 }, choice: 'A', revealed: true });
    const line = after.container.querySelector('.v2-meta [data-testid="card-count"]')!;
    expect(line.textContent).toBe("You're with the majority · Sign in to count it");
    expect(after.container.querySelector('[data-testid="card-skip"]')).toBeNull();
    expect(after.container.querySelectorAll('.v2-card-footer > *')).toHaveLength(1);
  });
  it('uses the layout the feed chose over the question’s own', () => {
    const view = mount('compare', { format: 'type' });
    expect(view.card.getAttribute('data-layout')).toBe('type');
    expect(view.container.querySelector('img[data-pinch-image]')).toBeNull();
  });
  it('shows both photos side by side with an answer box under each', () => {
    const view = mount('compare');
    expect(view.container.querySelectorAll('.v2-col .v2-stage img')).toHaveLength(2);
    expect(view.container.querySelectorAll('.v2-col .v2-answer')).toHaveLength(2);
  });
  it('moves only the affected photo’s crop to keep its subject in frame', () => {
    const view = mount('compare', { poll: { ...previewPolls[0], format: 'compare', imageAPosition: '78.49% center' } });
    const images = view.container.querySelectorAll<HTMLElement>('.v2-col .v2-stage img');
    expect(images[0].style.objectPosition).toBe('78.49% center');
    expect(images[1].style.objectPosition).toBe('');
  });
});

it('hides majority and percentages below ten member votes, including after a guest pick', () => {
  const view = mount('compare', { poll: { ...previewPolls[0], format: 'compare', sourceKind: 'poll', evidenceKind: 'recorded', votes: 2, votesA: 1, votesB: 1, optionA: { en: 'Feteer', ar: 'فطير' }, optionB: { en: 'Koshary', ar: 'كشري' } }, choice: 'A', revealed: true });
  expect(view.getByTestId('card-count').textContent).toContain('3 votes so far: 2 Feteer · 1 Koshary');
  expect(view.queryByTestId('pick-standing')).toBeNull();
  expect(view.card.textContent).not.toContain('%');
});
