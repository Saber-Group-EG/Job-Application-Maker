import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import html2canvas from 'html2canvas';
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  GlobeIcon,
  ImageIcon,
  Loader2Icon,
  SendIcon,
  SparklesIcon,
} from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Dialog, Segmented, textareaClass } from '../ui/kit';
import { buildJobLink } from '../../utils/publicJobLinks';
import { useQueryClient } from '@tanstack/react-query';
import {
  jobDistributionKeys,
  useJobDistribution,
  useMetaPages,
  usePostJobToMeta,
  usePostJobToTelegram,
  useSetJobAutoPost,
  useTelegramChannels,
  useWriteJobPosts,
} from '../../hooks/queries/useJobDistribution';
import { jobDistributionService, type AutoPostChannel, type SharePlatform } from '../../services/jobDistributionService';
import { uploadToR2 } from '../../utils/uploadToR2';
import { paths } from '../../router/Paths';
import { HIRING_TIME_ZONE } from '../../utils/hiringDates';

type Lang = 'en' | 'ar';

/** A plain "f" mark (lucide's brand icons are deprecated). */
const FacebookMark = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M14 8h3V4h-3c-2.8 0-4.5 1.9-4.5 4.6V11H7v4h2.5v9h4v-9h3l.5-4h-3.5V8.8c0-.5.3-.8.5-.8Z" />
  </svg>
);

const PLATFORMS: { value: SharePlatform; label: string }[] = [
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'x', label: 'X' },
  { value: 'telegram', label: 'Telegram' },
];

const textOf = (value: any, lang: Lang): string => {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  return (value[lang] || value.en || value.ar || '').trim();
};

const WORDS = {
  en: {
    hiring: "We're hiring",
    type: { 'full-time': 'Full-time', 'part-time': 'Part-time', contract: 'Contract', internship: 'Internship' } as Record<string, string>,
    arrangement: { 'on-site': 'On-site', remote: 'Remote', hybrid: 'Hybrid' } as Record<string, string>,
    deadline: 'Apply by',
    apply: 'Apply here',
    applyBio: 'Apply through the link in our bio',
    tags: '#hiring #jobs #careers',
  },
  ar: {
    hiring: 'مطلوب',
    type: { 'full-time': 'دوام كامل', 'part-time': 'دوام جزئي', contract: 'عقد', internship: 'تدريب' } as Record<string, string>,
    arrangement: { 'on-site': 'من المقر', remote: 'عن بُعد', hybrid: 'هجين' } as Record<string, string>,
    deadline: 'آخر موعد للتقديم',
    apply: 'للتقديم',
    applyBio: 'قدّم من الرابط في البايو',
    tags: '#وظائف #وظائف_شاغرة #توظيف',
  },
};

// Where a platform caps a post, the description is cut to fit (at a line or
// sentence end). Facebook takes the whole description.
const DESCRIPTION_LIMIT: Partial<Record<SharePlatform, number>> = { linkedin: 2600, instagram: 1800, telegram: 3000 };

const fitDescription = (value: string, max?: number) => {
  const text = value.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!max || text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '));
  return `${(end > max * 0.6 ? cut.slice(0, end + 1) : cut).trim()}…`;
};

/** Ready-to-post text without AI, from the job's own facts. */
const templatePost = (job: any, platform: SharePlatform, lang: Lang): string => {
  const w = WORDS[lang];
  const title = textOf(job.title, lang);
  const company = textOf(job.companyId?.name, lang);
  const details = [w.type[job.employmentType], w.arrangement[job.workArrangement], job.location?.city]
    .filter(Boolean)
    .join(' · ');
  const deadline = job.registrationEnd
    ? new Date(job.registrationEnd).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: HIRING_TIME_ZONE,
      })
    : '';
  const description = fitDescription(textOf(job.description, lang), DESCRIPTION_LIMIT[platform]);

  if (platform === 'x') {
    return `${w.hiring}: ${title}${company ? ` @ ${company}` : ''}${details ? ` (${details})` : ''} ${lang === 'ar' ? '#وظائف' : '#hiring'}`;
  }
  const bold = platform === 'whatsapp' ? (s: string) => `*${s}*` : (s: string) => s;
  const lines = [
    `${bold(`${w.hiring}: ${title}`)}`,
    company ? `🏢 ${company}` : '',
    details ? `📍 ${details}` : '',
    deadline ? `🗓 ${w.deadline}: ${deadline}` : '',
    description && platform !== 'whatsapp' ? `\n${description}` : '',
    platform === 'instagram' ? `\n👉 ${w.applyBio}` : '',
    platform === 'linkedin' || platform === 'instagram' ? `\n${w.tags}` : '',
  ];
  return lines.filter(Boolean).join('\n');
};

/** The platform's own "share" page, filled in where it allows. */
const shareUrl = (platform: SharePlatform, text: string, link: string): string | null => {
  const e = encodeURIComponent;
  switch (platform) {
    case 'linkedin':
      return `https://www.linkedin.com/feed/?shareActive=true&text=${e(`${text}\n\n${link}`)}`;
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${e(link)}`;
    case 'whatsapp':
      return `https://wa.me/?text=${e(`${text}\n\n${link}`)}`;
    case 'x':
      return `https://twitter.com/intent/tweet?text=${e(text)}&url=${e(link)}`;
    case 'telegram':
      return `https://t.me/share/url?url=${e(link)}&text=${e(text)}`;
    default:
      return null; // Instagram has no web share page
  }
};

const copyText = async (value: string) => {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    window.prompt('Copy:', value);
    return false;
  }
};

interface Props {
  job: any | null;
  open: boolean;
  onClose: () => void;
}

/**
 * "Promote job": where the platform posts it by itself (Telegram channels,
 * Google for Jobs) and a share kit for everywhere else: a ready post per
 * platform (template, or written by AI), the tracked link, the platform's
 * share page, and a square job card image for Instagram/Facebook.
 */
export default function PromoteJobDialog({ job, open, onClose }: Props) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const jobId: string | undefined = job?._id;
  const companyId: string | undefined = job?.companyId?._id ?? (typeof job?.companyId === 'string' ? job.companyId : undefined);
  const canPost = !!hasPermission && hasPermission('Job Position Management', 'write');
  // Connecting channels is a company setting.
  const canManageSettings = !!hasPermission && hasPermission('Company Management', 'write');

  const defaultLang: Lang = job?.language === 'ar' && !job?.bilingual ? 'ar' : 'en';
  const [lang, setLang] = useState<Lang>(defaultLang);
  const [platform, setPlatform] = useState<SharePlatform>('linkedin');
  const [drafts, setDrafts] = useState<Partial<Record<string, string>>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const { data: telegram } = useTelegramChannels(companyId, open);
  const { data: dist } = useJobDistribution(jobId, open);
  const { data: meta } = useMetaPages(companyId, open);
  const postTelegram = usePostJobToTelegram();
  const postMeta = usePostJobToMeta();
  const queryClient = useQueryClient();
  const [socialBusy, setSocialBusy] = useState(false);
  const [socialError, setSocialError] = useState<string | null>(null);
  const autoImageFor = useRef<string | null>(null);
  const writePosts = useWriteJobPosts();
  const setAutoPost = useSetJobAutoPost();

  useEffect(() => {
    if (!open) return;
    setLang(defaultLang);
    setPlatform('linkedin');
    setDrafts({});
    setCopied(null);
    writePosts.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, jobId]);

  const key = `${platform}:${lang}`;
  const text = drafts[key] ?? (job ? templatePost(job, platform, lang) : '');
  const link = job ? buildJobLink(job, platform) : '';
  const hasArabic = Boolean(job && (job.bilingual || job.language === 'ar'));
  const hasEnglish = Boolean(job && (job.bilingual || job.language !== 'ar'));

  const googleEntry = dist?.distribution.find((d) => d.channel === 'google');
  const metaEntries = useMemo(
    () =>
      new Map(
        (dist?.distribution || [])
          .filter((d) => d.channel === 'facebook' || d.channel === 'instagram')
          .map((d) => [d.channel + ':' + d.target, d])
      ),
    [dist]
  );
  const metaPages = meta?.allowedByPlan ? meta.pages : [];
  const wantsInstagram = metaPages.some((p) => p.instagram && p.instagramAutoPost);

  /** The square card as a canvas (drops the logo if it would block export). */
  const renderCard = async () => {
    const render = () =>
      html2canvas(cardRef.current!, { scale: 1, useCORS: true, backgroundColor: '#0f172a', logging: false });
    try {
      const canvas = await render();
      canvas.toDataURL(); // throws when a cross-origin logo tainted it
      return canvas;
    } catch {
      cardRef.current!.querySelector('img')?.remove();
      return render();
    }
  };

  /** Makes the job's JPEG card, stores it and records it on the job (Instagram needs it). */
  const makeSocialImage = async () => {
    if (!cardRef.current || !job) return null;
    const canvas = await renderCard();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw new Error('Could not create the image');
    const file = new File([blob], (job.slug || 'job') + '-' + lang + '.jpg', { type: 'image/jpeg' });
    const url = await uploadToR2(file, 'job-images');
    const { socialImage } = await jobDistributionService.saveSocialImage({ jobId: job._id, url, language: lang });
    queryClient.setQueryData(jobDistributionKeys.job(job._id), (old: any) => (old ? { ...old, socialImage } : old));
    return socialImage;
  };

  // Instagram auto-posting waits for the job image: make it once, quietly,
  // when someone who can post opens this for an open job that has none yet.
  useEffect(() => {
    if (!open || !job || !canPost || !dist || dist.socialImage || !dist.open || !wantsInstagram) return;
    if (autoImageFor.current === job._id) return;
    autoImageFor.current = job._id;
    const timer = window.setTimeout(() => {
      makeSocialImage().catch(() => {
        /* the image row offers to try again */
      });
    }, 600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, job?._id, canPost, dist, wantsInstagram]);

  const onMakeImage = async () => {
    setSocialBusy(true);
    setSocialError(null);
    try {
      await makeSocialImage();
    } catch (err) {
      setSocialError((err as Error)?.message || String(err));
    } finally {
      setSocialBusy(false);
    }
  };

  const onPostMeta = async (pageId: string, platform: 'facebook' | 'instagram') => {
    if (!job || !companyId) return;
    setSocialError(null);
    try {
      if (platform === 'instagram' && !dist?.socialImage) {
        setSocialBusy(true);
        await makeSocialImage();
      }
      await postMeta.mutateAsync({ jobId: job._id, pageId, platform, companyId });
    } catch (err) {
      setSocialError((err as Error)?.message || String(err));
    } finally {
      setSocialBusy(false);
    }
  };
  const telegramEntries = useMemo(
    () => new Map((dist?.distribution || []).filter((d) => d.channel === 'telegram').map((d) => [d.target, d])),
    [dist]
  );

  if (!job) return null;

  const flash = (id: string) => {
    setCopied(id);
    window.setTimeout(() => setCopied((c) => (c === id ? null : c)), 1500);
  };

  const onCopy = async () => {
    await copyText(platform === 'instagram' ? text : `${text}\n\n${link}`);
    flash('text');
  };

  const onOpen = async () => {
    // Facebook's share page can't be pre-filled with text: copy it first.
    await copyText(`${text}\n\n${link}`);
    const url = shareUrl(platform, text, link);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
    flash('open');
  };

  const onWriteWithAi = async () => {
    if (!companyId) return;
    try {
      const result = await writePosts.mutateAsync({
        jobId: job._id,
        companyId,
        platforms: PLATFORMS.map((p) => p.value),
        language: lang,
      });
      setDrafts((prev) => {
        const next = { ...prev };
        for (const [p, value] of Object.entries(result.posts)) if (value) next[`${p}:${result.language}`] = value;
        return next;
      });
    } catch {
      /* error shown below */
    }
  };

  const onDownloadImage = async () => {
    if (!cardRef.current) return;
    setImageBusy(true);
    try {
      const canvas = await renderCard();
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `${job.slug || 'job'}-${lang}.png`;
      a.click();
    } finally {
      setImageBusy(false);
    }
  };

  const title = textOf(job.title, lang);
  const company = textOf(job.companyId?.name, lang);
  const w = WORDS[lang];
  const channels = telegram?.channels || [];
  const autoOff = new Set<AutoPostChannel>(dist?.autoPostOff || []);

  /** Stops (or brings back) automatic posting of this job to one channel. */
  const autoPostButton = (channel: AutoPostChannel, label?: string) => {
    if (!canPost || !dist) return null;
    const off = autoOff.has(channel);
    const busy = setAutoPost.isPending && setAutoPost.variables?.channel === channel;
    return (
      <Button
        size="sm"
        variant={off ? 'primary' : 'secondary'}
        loading={busy}
        disabled={setAutoPost.isPending}
        onClick={() => setAutoPost.mutate({ jobId: job._id, channel, enabled: off })}
      >
        {off
          ? t('promoteAutoResume', 'jobs', { platform: label ? ` (${label})` : '' })
          : t('promoteAutoStop', 'jobs', { platform: label ? ` (${label})` : '' })}
      </Button>
    );
  };
  const settingsLink = (key: string) =>
    canManageSettings ? (
      <>
        {' '}
        <Link to={paths.recruiting.integrations} className="font-medium text-brand-600 hover:underline dark:text-brand-400">
          {t(key, 'jobs')}
        </Link>
      </>
    ) : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={t('promoteTitle', 'jobs')}
      description={title}
    >
      <div className="space-y-6">
        {/* ── Posted automatically ─────────────────────────────── */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t('promoteAutoTitle', 'jobs')}</h3>

          <div className="flex flex-wrap items-start gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <GlobeIcon className="mt-0.5 size-4 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium text-slate-800 dark:text-slate-100">Google for Jobs</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {dist && !dist.open
                  ? t('promoteGoogleClosed', 'jobs')
                  : autoOff.has('google')
                    ? t('promoteGoogleOff', 'jobs')
                    : googleEntry?.status === 'posted'
                      ? t('promoteGoogleSent', 'jobs', { date: new Date(googleEntry.postedAt || '').toLocaleDateString() })
                      : t('promoteGoogleSitemap', 'jobs')}
              </p>
            </div>
            {autoPostButton('google')}
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-700">
            <div className="flex flex-wrap items-start gap-3 p-3">
              <SendIcon className="mt-0.5 size-4 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium text-slate-800 dark:text-slate-100">Telegram</p>
                {telegram && !telegram.configured ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('promoteTgNotSetUp', 'jobs')}
                    {settingsLink('promoteOpenSettings')}
                  </p>
                ) : telegram && !telegram.allowedByPlan ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('promoteTgNotOnPlan', 'jobs')}</p>
                ) : channels.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('promoteTgNoChannels', 'jobs')}
                    {settingsLink('promoteTgConnect')}
                  </p>
                ) : autoOff.has('telegram') ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('promoteAutoOffJob', 'jobs')}</p>
                ) : null}
              </div>
              {telegram?.configured && telegram.allowedByPlan && channels.length > 0 && autoPostButton('telegram')}
            </div>
            {channels.length > 0 && telegram?.allowedByPlan && (
              <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                {channels.map((c) => {
                  const entry = telegramEntries.get(c.chatId);
                  const busy = postTelegram.isPending && postTelegram.variables?.chatId === c.chatId;
                  return (
                    <li key={c._id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <div className="min-w-0 text-sm">
                        <p className="truncate text-slate-700 dark:text-slate-200">{c.title || c.username}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {entry?.status === 'posted' ? (
                            <>
                              {t('promoteTgPosted', 'jobs', { date: new Date(entry.postedAt || '').toLocaleString() })}
                              {entry.url && (
                                <a href={entry.url} target="_blank" rel="noopener noreferrer" className="ms-1 inline-flex items-center gap-0.5 text-brand-600 hover:underline dark:text-brand-400">
                                  {t('promoteView', 'jobs')} <ExternalLinkIcon className="size-3" />
                                </a>
                              )}
                            </>
                          ) : entry?.status === 'failed' ? (
                            <span className="text-amber-700 dark:text-amber-400">{entry.error}</span>
                          ) : c.autoPost && autoOff.has('telegram') ? (
                            t('promoteAutoOffJob', 'jobs')
                          ) : c.autoPost ? (
                            t('promoteTgAuto', 'jobs')
                          ) : (
                            t('promoteTgNotPosted', 'jobs')
                          )}
                        </p>
                      </div>
                      {canPost && (
                        <Button
                          size="sm"
                          loading={busy}
                          disabled={dist ? !dist.open : false}
                          onClick={() => postTelegram.mutate({ jobId: job._id, chatId: c.chatId, companyId: companyId! })}
                        >
                          {entry?.status === 'posted' ? t('promotePostAgain', 'jobs') : t('promotePostNow', 'jobs')}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {postTelegram.isError && (
              <p className="border-t border-slate-100 px-3 py-2 text-xs text-rose-600 dark:border-slate-800">
                {(postTelegram.error as Error)?.message}
              </p>
            )}
          </div>

          {meta?.configured && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-700">
              <div className="flex flex-wrap items-start gap-3 p-3">
                <FacebookMark className="mt-0.5 size-4 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium text-slate-800 dark:text-slate-100">{t('promoteMetaTitle', 'jobs')}</p>
                  {!meta.allowedByPlan ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('promoteMetaNotOnPlan', 'jobs')}</p>
                  ) : metaPages.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('promoteMetaNoPages', 'jobs')}
                      {settingsLink('promoteTgConnect')}
                    </p>
                  ) : null}
                </div>
                {metaPages.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {autoPostButton('facebook', 'Facebook')}
                    {metaPages.some((p) => p.instagram) && autoPostButton('instagram', 'Instagram')}
                  </div>
                )}
              </div>
              {metaPages.length > 0 && (
                <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                  {metaPages.flatMap((p) => {
                    const rows: { platform: 'facebook' | 'instagram'; target: string; name: string; auto: boolean }[] = [
                      { platform: 'facebook', target: p.pageId, name: p.name, auto: p.facebookAutoPost },
                    ];
                    if (p.instagram) {
                      rows.push({ platform: 'instagram', target: p.instagram.id, name: '@' + p.instagram.username, auto: p.instagramAutoPost });
                    }
                    return rows.map((r) => {
                      const entry = metaEntries.get(r.platform + ':' + r.target);
                      const busy =
                        (postMeta.isPending && postMeta.variables?.pageId === p.pageId && postMeta.variables?.platform === r.platform) ||
                        (socialBusy && r.platform === 'instagram');
                      return (
                        <li key={r.platform + ':' + r.target} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                          <div className="min-w-0 text-sm">
                            <p className="truncate text-slate-700 dark:text-slate-200">
                              <span className="text-slate-500 dark:text-slate-400">{r.platform === 'facebook' ? 'Facebook' : 'Instagram'} · </span>
                              {r.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {entry?.status === 'posted' ? (
                                <>
                                  {t('promoteTgPosted', 'jobs', { date: new Date(entry.postedAt || '').toLocaleString() })}
                                  {entry.url && (
                                    <a href={entry.url} target="_blank" rel="noopener noreferrer" className="ms-1 inline-flex items-center gap-0.5 text-brand-600 hover:underline dark:text-brand-400">
                                      {t('promoteView', 'jobs')} <ExternalLinkIcon className="size-3" />
                                    </a>
                                  )}
                                </>
                              ) : entry?.status === 'failed' ? (
                                <span className="text-amber-700 dark:text-amber-400">{entry.error}</span>
                              ) : r.auto && autoOff.has(r.platform) ? (
                                t('promoteAutoOffJob', 'jobs')
                              ) : r.auto ? (
                                r.platform === 'instagram' && !dist?.socialImage ? t('promoteIgWaitsImage', 'jobs') : t('promoteTgAuto', 'jobs')
                              ) : (
                                t('promoteMetaNotPosted', 'jobs')
                              )}
                            </p>
                          </div>
                          {canPost && (
                            <Button
                              size="sm"
                              loading={busy}
                              disabled={(dist ? !dist.open : false) || socialBusy || postMeta.isPending}
                              onClick={() => onPostMeta(p.pageId, r.platform)}
                            >
                              {entry?.status === 'posted' ? t('promotePostAgain', 'jobs') : t('promotePostNow', 'jobs')}
                            </Button>
                          )}
                        </li>
                      );
                    });
                  })}
                  {metaPages.some((p) => p.instagram) && (
                    <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2 text-sm">
                        {dist?.socialImage ? (
                          <a href={dist.socialImage.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                            <img src={dist.socialImage.url} alt="" className="size-10 rounded object-cover" />
                          </a>
                        ) : (
                          <ImageIcon className="size-4 shrink-0 text-slate-400" />
                        )}
                        <div className="min-w-0">
                          <p className="text-slate-700 dark:text-slate-200">{t('promoteImageTitle', 'jobs')}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {dist?.socialImage
                              ? t('promoteImageReady', 'jobs', { date: new Date(dist.socialImage.createdAt).toLocaleString() })
                              : t('promoteImageNone', 'jobs')}
                          </p>
                        </div>
                      </div>
                      {canPost && (
                        <Button size="sm" loading={socialBusy && !postMeta.isPending} disabled={socialBusy} onClick={onMakeImage}>
                          {dist?.socialImage ? t('promoteImageRemake', 'jobs') : t('promoteImageMake', 'jobs')}
                        </Button>
                      )}
                    </li>
                  )}
                </ul>
              )}
              {socialError && (
                <p className="border-t border-slate-100 px-3 py-2 text-xs text-rose-600 dark:border-slate-800">{socialError}</p>
              )}
            </div>
          )}
        </section>

        {/* ── Share kit ─────────────────────────────────────────── */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t('promoteShareTitle', 'jobs')}</h3>
            {hasArabic && hasEnglish && (
              <Segmented<Lang>
                ariaLabel={t('promoteLanguage', 'jobs')}
                value={lang}
                onChange={setLang}
                options={[
                  { value: 'en', label: 'English' },
                  { value: 'ar', label: 'العربية' },
                ]}
              />
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('promoteShareHint', 'jobs')}</p>

          <div className="-mx-1 flex flex-wrap gap-1">
            {PLATFORMS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setPlatform(p.value)}
                aria-pressed={platform === p.value}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  platform === p.value
                    ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <textarea
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
            value={text}
            onChange={(e) => setDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
            rows={9}
            aria-label={t('promotePostText', 'jobs')}
            className={textareaClass}
          />
          <p className="truncate text-xs text-slate-500 dark:text-slate-400" dir="ltr">
            🔗 {link}
          </p>
          {platform === 'instagram' && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('promoteInstagramHint', 'jobs')}</p>
          )}
          {platform === 'facebook' && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('promoteFacebookHint', 'jobs')}</p>
          )}
          {writePosts.isError && (
            <p className="text-xs text-rose-600">{(writePosts.error as Error)?.message}</p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              icon={writePosts.isPending ? <Loader2Icon className="size-4 animate-spin" /> : <SparklesIcon className="size-4" />}
              disabled={writePosts.isPending || !companyId}
              onClick={onWriteWithAi}
            >
              {t('promoteWriteAi', 'jobs')}
            </Button>
            <Button icon={copied === 'text' ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />} onClick={onCopy}>
              {platform === 'instagram' ? t('promoteCopyCaption', 'jobs') : t('promoteCopy', 'jobs')}
            </Button>
            {platform !== 'instagram' && (
              <Button variant="primary" icon={<ExternalLinkIcon className="size-4" />} onClick={onOpen}>
                {t('promoteOpen', 'jobs', { platform: PLATFORMS.find((p) => p.value === platform)?.label ?? '' })}
              </Button>
            )}
            {(platform === 'instagram' || platform === 'facebook' || platform === 'linkedin') && (
              <Button icon={<DownloadIcon className="size-4" />} loading={imageBusy} onClick={onDownloadImage}>
                {t('promoteDownloadImage', 'jobs')}
              </Button>
            )}
          </div>
          {copied === 'open' && <Badge tone="green">{t('promoteCopiedOpen', 'jobs')}</Badge>}
        </section>
      </div>

      {/* Off-screen square card rendered to PNG by html2canvas. */}
      <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
        <div
          ref={cardRef}
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          style={{
            width: 1080,
            height: 1080,
            padding: 96,
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
            color: '#ffffff',
            fontFamily: lang === 'ar' ? 'Tahoma, Arial, sans-serif' : 'Inter, Arial, sans-serif',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
            {job.companyId?.logoPath && (
              <img
                src={job.companyId.logoPath}
                crossOrigin="anonymous"
                alt=""
                style={{ width: 120, height: 120, objectFit: 'contain', borderRadius: 24, background: '#ffffff', padding: 12 }}
              />
            )}
            <div style={{ fontSize: 44, fontWeight: 600, opacity: 0.9 }}>{company}</div>
          </div>
          <div>
            <div style={{ fontSize: 48, fontWeight: 600, color: '#93c5fd', marginBottom: 24 }}>{w.hiring}</div>
            <div style={{ fontSize: title.length > 40 ? 76 : 96, fontWeight: 800, lineHeight: 1.1 }}>{title}</div>
            <div style={{ marginTop: 40, fontSize: 40, opacity: 0.85 }}>
              {[w.type[job.employmentType], w.arrangement[job.workArrangement], job.location?.city].filter(Boolean).join('  ·  ')}
            </div>
          </div>
          <div
            style={{
              alignSelf: 'flex-start',
              background: '#ffffff',
              color: '#1e3a8a',
              fontSize: 44,
              fontWeight: 700,
              padding: '24px 48px',
              borderRadius: 999,
            }}
          >
            {lang === 'ar' ? 'قدّم الآن' : 'Apply now'}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
