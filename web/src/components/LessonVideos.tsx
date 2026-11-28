import { useState } from "react";
import { formatDate } from "../lib/format.ts";
import type { LessonVideo } from "../lib/types.ts";

const CAPTIONS: Record<LessonVideo["captions"], string> = {
  human: "captions written by people",
  "auto-generated": "automatic captions only",
  none: "no captions",
};

/**
 * One video, embedded from YouTube's privacy-enhanced domain only after the learner presses the button: opening
 * the lesson contacts no third party. The text summary is always shown, for everyone who cannot or does not
 * watch (REMAINING_WORK.md §4.8). The CSP allows exactly this frame origin, and only when a lesson has a video.
 */
function VideoItem({ v }: { v: LessonVideo }) {
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="video">
      <div className="video__frame">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?autoplay=1`}
            title={`Video: ${v.title}`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            loading="lazy"
          />
        ) : (
          <button type="button" className="video__play" onClick={() => setPlaying(true)}>
            <span className="video__play-label">Play video: {v.title}</span>
            <span className="video__play-note">{v.duration} · loads the player from youtube-nocookie.com</span>
          </button>
        )}
      </div>
      <figcaption>
        <p className="video__meta">
          {v.creator} · {v.duration} · {CAPTIONS[v.captions]} · watched in full by a reviewer on {formatDate(v.watchedOn)} ·{" "}
          <a href={v.url} rel="noopener noreferrer">
            open on YouTube
          </a>
        </p>
        <p className="video__summary">
          <strong>What the video shows:</strong> {v.summary}
        </p>
      </figcaption>
    </figure>
  );
}

export function LessonVideos({ videos }: { videos: LessonVideo[] }) {
  if (!videos.length) return null;
  return (
    <section className="section videos" aria-labelledby="lesson-videos-h">
      <h2 id="lesson-videos-h">{videos.length === 1 ? "Video" : "Videos"}</h2>
      {videos.map((v) => (
        <VideoItem key={v.youtubeId} v={v} />
      ))}
    </section>
  );
}
