import { useState } from "react";
import { formatDate } from "../lib/format.ts";
import { useI18n, type MessageKey } from "../lib/i18n.tsx";
import type { LessonVideo } from "../lib/types.ts";

const CAPTIONS: Record<LessonVideo["captions"], MessageKey> = {
  human: "components.videoCaptionsHuman",
  "auto-generated": "components.videoCaptionsAuto",
  none: "components.videoCaptionsNone",
};

/**
 * One video, embedded from YouTube's privacy-enhanced domain only after the learner presses the button: opening
 * the lesson contacts no third party. The text summary is always shown, for everyone who cannot or does not
 * watch (REMAINING_WORK.md §4.8). The CSP allows exactly this frame origin, and only when a lesson has a video.
 */
function VideoItem({ v }: { v: LessonVideo }) {
  const { t, rich, contentLang } = useI18n();
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="video">
      <div className="video__frame">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?autoplay=1`}
            title={t("components.videoFrameTitle", { title: v.title })}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            loading="lazy"
          />
        ) : (
          <button type="button" className="video__play" onClick={() => setPlaying(true)}>
            <span className="video__play-label">{rich("components.videoPlay", { title: <span lang={contentLang}>{v.title}</span> })}</span>
            <span className="video__play-note">{t("components.videoPlayNote", { duration: v.duration })}</span>
          </button>
        )}
      </div>
      <figcaption>
        <p className="video__meta">
          {rich("components.videoMeta", {
            creator: <span lang={contentLang}>{v.creator}</span>,
            duration: v.duration,
            captions: t(CAPTIONS[v.captions]),
            date: formatDate(v.watchedOn),
            link: (chunks) => (
              <a href={v.url} rel="noopener noreferrer">
                {chunks}
              </a>
            ),
          })}
        </p>
        <p className="video__summary">
          {rich("components.videoShows", { strong: (chunks) => <strong>{chunks}</strong>, summary: <span lang={contentLang}>{v.summary}</span> })}
        </p>
      </figcaption>
    </figure>
  );
}

export function LessonVideos({ videos }: { videos: LessonVideo[] }) {
  const { t } = useI18n();
  if (!videos.length) return null;
  return (
    <section className="section videos" aria-labelledby="lesson-videos-h">
      <h2 id="lesson-videos-h">{t("components.videosHeading", { count: videos.length })}</h2>
      {videos.map((v) => (
        <VideoItem key={v.youtubeId} v={v} />
      ))}
    </section>
  );
}
