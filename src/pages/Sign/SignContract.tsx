// Public contract signing page: /sign/:token (no account; the link is the key).
// The person reads the contract as it was sent, confirms a code sent to their
// email, signs by drawing or typing their name, and agrees.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { CheckCircle2, Eraser, Loader2, Mail, PenLine, ShieldCheck, Type } from 'lucide-react';
import { generateContractPDF, downloadContractAsPdf } from '../../utils/contractPdfGenerator';
import type { JobContract } from '../../services/contractsService';

type Lang = 'en' | 'ar';
type View = { contract: JobContract; lang: Lang; signerName: string; email: string; expiresAt: string; fingerprint: string };

const API = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

const T = {
  en: {
    title: 'Sign your employment contract',
    loading: 'Loading your contract…',
    invalid: 'This link is not valid any more',
    invalidText: 'It may have been used, cancelled or replaced by a newer one. Ask the company to send the contract again if you still need to sign.',
    expired: 'This link has expired',
    expiredText: 'Signing links last 72 hours. Ask the company to send the contract again.',
    read: 'Read the contract below before signing.',
    step1: '1. Confirm it is you',
    sendCode: 'Email me a code',
    codeSentTo: 'We sent a 6-digit code to {email}.',
    resend: 'Send a new code',
    codeLabel: 'Code',
    step2: '2. Sign',
    draw: 'Draw',
    type: 'Type your name',
    drawHint: 'Sign with your finger or mouse in the box.',
    clear: 'Clear',
    typedLabel: 'Your full name',
    agree: 'I have read this contract and I agree to sign it electronically.',
    sign: 'Sign contract',
    signing: 'Signing…',
    done: 'Contract signed',
    doneText: 'Thank you. The company has been told, and we emailed you a confirmation.',
    download: 'Download a signed copy',
    fingerprint: 'Contract fingerprint',
    needCode: 'Enter the 6-digit code from your email.',
    needSignature: 'Draw your signature or type your name.',
    needAgree: 'Tick the box to agree.',
    langSwitch: 'العربية',
    expires: 'Link expires {date}',
  },
  ar: {
    title: 'توقيع عقد العمل',
    loading: 'جارٍ تحميل العقد…',
    invalid: 'هذا الرابط لم يعد صالحًا',
    invalidText: 'ربما استُخدم أو أُلغي أو استُبدل برابط أحدث. اطلب من الشركة إرسال العقد مرة أخرى إن كنت ما زلت تحتاج إلى التوقيع.',
    expired: 'انتهت صلاحية الرابط',
    expiredText: 'روابط التوقيع صالحة ٧٢ ساعة. اطلب من الشركة إرسال العقد مرة أخرى.',
    read: 'اقرأ العقد أدناه قبل التوقيع.',
    step1: '١. تأكيد هويتك',
    sendCode: 'أرسل لي رمزًا على البريد',
    codeSentTo: 'أرسلنا رمزًا من ٦ أرقام إلى {email}.',
    resend: 'إرسال رمز جديد',
    codeLabel: 'الرمز',
    step2: '٢. التوقيع',
    draw: 'ارسم توقيعك',
    type: 'اكتب اسمك',
    drawHint: 'وقّع بإصبعك أو بالماوس داخل المربع.',
    clear: 'مسح',
    typedLabel: 'اسمك الكامل',
    agree: 'قرأت هذا العقد وأوافق على توقيعه إلكترونيًا.',
    sign: 'توقيع العقد',
    signing: 'جارٍ التوقيع…',
    done: 'تم توقيع العقد',
    doneText: 'شكرًا لك. تم إبلاغ الشركة، وأرسلنا لك تأكيدًا على بريدك.',
    download: 'تنزيل نسخة موقّعة',
    fingerprint: 'بصمة العقد',
    needCode: 'أدخل الرمز المكوّن من ٦ أرقام من بريدك.',
    needSignature: 'ارسم توقيعك أو اكتب اسمك.',
    needAgree: 'ضع علامة للموافقة.',
    langSwitch: 'English',
    expires: 'ينتهي الرابط {date}',
  },
} as const;

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

async function call<R>(path: string, body?: unknown): Promise<R> {
  const res = await fetch(`${API}/public/esign/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json?.message || 'Request failed'), { code: json?.code, status: res.status });
  return json.data as R;
}

/** A drawing pad that works with mouse, pen and touch, sharp on any screen. */
function SignaturePad({ onChange, clearLabel, hint }: { onChange: (png: string | null) => void; clearLabel: string; hint: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const dirty = useRef(false);

  const setup = useCallback(() => {
    const c = ref.current;
    if (!c) return;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const { width, height } = c.getBoundingClientRect();
    c.width = width * ratio;
    c.height = height * ratio;
    const ctx = c.getContext('2d')!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1e3a8a';
    dirty.current = false;
    onChange(null);
  }, [onChange]);

  useEffect(() => {
    setup();
  }, [setup]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const ctx = e.currentTarget.getContext('2d')!;
    const p = point(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = e.currentTarget.getContext('2d')!;
    const p = point(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    dirty.current = true;
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    if (dirty.current && ref.current) onChange(ref.current.toDataURL('image/png'));
  };

  return (
    <div>
      <canvas
        ref={ref}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
        className="h-40 w-full touch-none rounded-xl border-2 border-dashed border-slate-300 bg-white"
        aria-label={hint}
      />
      <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
        <span>{hint}</span>
        <button type="button" onClick={setup} className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-slate-100">
          <Eraser className="size-3.5" />
          {clearLabel}
        </button>
      </div>
    </div>
  );
}

export default function SignContract() {
  const { token = '' } = useParams();
  const [view, setView] = useState<View | null>(null);
  const [lang, setLang] = useState<Lang>('ar');
  const [problem, setProblem] = useState<'invalid' | 'expired' | null>(null);
  const [html, setHtml] = useState('');
  const [codeSentTo, setCodeSentTo] = useState('');
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<'drawn' | 'typed'>('drawn');
  const [drawing, setDrawing] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState<'code' | 'sign' | null>(null);
  const [error, setError] = useState('');
  const [signed, setSigned] = useState<{ signedAt: string; fingerprint: string } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const t = T[lang];

  useEffect(() => {
    call<View>(token)
      .then((v) => {
        setView(v);
        setLang(v.lang);
        setTyped(v.signerName);
      })
      .catch((e) => setProblem(e.code === 'LINK_EXPIRED' ? 'expired' : 'invalid'));
  }, [token]);

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.title = t.title;
  }, [lang, t.title]);

  // The contract, drawn by the same code as the PDF.
  useEffect(() => {
    if (!view) return;
    // Same letter as the PDF; on a phone the page margins shrink so it reads well.
    generateContractPDF({ contract: view.contract, lang }).then((h) =>
      setHtml(h.replace('</style>', '@media (max-width: 640px) { .pdf-container { padding: 18px 16px !important; } }</style>'))
    );
  }, [view, lang]);

  const fitFrame = () => {
    const doc = frame.current?.contentDocument;
    if (doc && frame.current) frame.current.style.height = `${doc.documentElement.scrollHeight + 8}px`;
  };

  const onDrawing = useCallback((png: string | null) => setDrawing(png), []);

  const sendCode = async () => {
    setError('');
    setBusy('code');
    try {
      const r = await call<{ email: string }>(`${token}/code`, {});
      setCodeSentTo(r.email);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const sign = async () => {
    setError('');
    if (!/^\d{6}$/.test(code.trim())) return setError(t.needCode);
    if (mode === 'drawn' ? !drawing : typed.trim().length < 2) return setError(t.needSignature);
    if (!agree) return setError(t.needAgree);
    setBusy('sign');
    try {
      const r = await call<{ signedAt: string; fingerprint: string }>(`${token}/sign`, {
        code: code.trim(),
        signatureType: mode,
        signatureImage: mode === 'drawn' ? drawing : undefined,
        typedName: mode === 'typed' ? typed.trim() : undefined,
        agree: true,
      });
      setSigned(r);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const downloadCopy = () => {
    if (!view || !signed) return;
    void downloadContractAsPdf(view.contract, lang, undefined, {
      signerName: mode === 'typed' ? typed.trim() : view.signerName,
      signedAt: signed.signedAt,
      signatureType: mode,
      signatureImage: mode === 'drawn' ? drawing : null,
      fingerprint: signed.fingerprint,
    });
  };

  const expires = useMemo(
    () => (view ? new Date(view.expiresAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''),
    [view, lang]
  );

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-slate-100 px-3 py-6 sm:px-6" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-lg font-bold text-slate-900 sm:text-xl">{t.title}</h1>
          <button
            type="button"
            onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t.langSwitch}
          </button>
        </header>
        {children}
      </div>
    </div>
  );

  if (problem)
    return shell(
      <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
        <p className="text-lg font-semibold text-slate-900">{problem === 'expired' ? t.expired : t.invalid}</p>
        <p className="mt-2 text-sm text-slate-600">{problem === 'expired' ? t.expiredText : t.invalidText}</p>
      </div>
    );
  if (!view)
    return shell(
      <div className="flex items-center justify-center gap-2 rounded-2xl bg-white p-10 text-slate-600 shadow-sm">
        <Loader2 className="size-5 animate-spin" />
        {t.loading}
      </div>
    );

  return shell(
    <>
      {signed ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
          <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
          <p className="mt-2 text-lg font-semibold text-emerald-900">{t.done}</p>
          <p className="mt-1 text-sm text-emerald-800">{t.doneText}</p>
          <button type="button" onClick={downloadCopy} className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
            {t.download}
          </button>
          <p className="mt-3 break-all font-mono text-[10px] text-emerald-700" dir="ltr">
            {t.fingerprint}: {signed.fingerprint}
          </p>
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          {t.read} <span className="text-slate-400">· {fill(t.expires, { date: expires })}</span>
        </p>
      )}

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <iframe ref={frame} title={t.title} srcDoc={html} onLoad={fitFrame} className="block min-h-[60vh] w-full border-0" />
      </div>

      {!signed && (
        <div className="space-y-5 rounded-2xl bg-white p-5 shadow-sm">
          <section>
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-slate-900">
              <Mail className="size-4" /> {t.step1}
            </h2>
            {codeSentTo ? (
              <div className="space-y-2">
                <p className="text-sm text-slate-600">
                  {t.codeSentTo.split('{email}')[0]}
                  <bdi dir="ltr" className="font-medium text-slate-800">{codeSentTo}</bdi>
                  {t.codeSentTo.split('{email}')[1]}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    dir="ltr"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    aria-label={t.codeLabel}
                    placeholder="••••••"
                    className="w-40 rounded-lg border border-slate-300 px-3 py-2 text-center font-mono text-lg tracking-[0.4em]"
                  />
                  <button type="button" onClick={sendCode} disabled={busy !== null} className="text-sm font-medium text-blue-700 hover:underline disabled:opacity-50">
                    {t.resend}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={sendCode}
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {busy === 'code' && <Loader2 className="size-4 animate-spin" />}
                {t.sendCode}
              </button>
            )}
          </section>

          <section>
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-slate-900">
              <PenLine className="size-4" /> {t.step2}
            </h2>
            <div className="mb-3 inline-flex rounded-lg border border-slate-200 p-0.5 text-sm">
              {(['drawn', 'typed'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${mode === m ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
                >
                  {m === 'drawn' ? <PenLine className="size-4" /> : <Type className="size-4" />}
                  {m === 'drawn' ? t.draw : t.type}
                </button>
              ))}
            </div>
            {mode === 'drawn' ? (
              <SignaturePad onChange={onDrawing} clearLabel={t.clear} hint={t.drawHint} />
            ) : (
              <div>
                <label className="mb-1 block text-sm text-slate-600" htmlFor="typed-name">
                  {t.typedLabel}
                </label>
                <input
                  id="typed-name"
                  dir="auto"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <p className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-3xl text-blue-900" dir="auto" style={{ fontFamily: "'Brush Script MT', 'Segoe Script', cursive" }}>
                  {typed || ' '}
                </p>
              </div>
            )}
          </section>

          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4" />
            {t.agree}
          </label>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

          <button
            type="button"
            onClick={sign}
            disabled={busy !== null || !codeSentTo}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-base font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {busy === 'sign' ? <Loader2 className="size-5 animate-spin" /> : <ShieldCheck className="size-5" />}
            {busy === 'sign' ? t.signing : t.sign}
          </button>
        </div>
      )}
    </>
  );
}
