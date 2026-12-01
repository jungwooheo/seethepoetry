'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import { QrCode, Copy, Check, Maximize2, Download, X, Smartphone } from 'lucide-react';
import { generateQrCode } from '@/app/lib/qrcode';

const emptySubscribe = () => () => {};

function useClientOrigin(): string {
  return useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ''
  );
}

export function useLessonJoinUrl(code: string): string {
  const origin = useClientOrigin();
  const cleanCode = code.trim().toUpperCase();
  const path = `/join?code=${encodeURIComponent(cleanCode)}`;
  return origin ? `${origin}${path}` : path;
}

interface QrSvgProps {
  value: string;
  sizePx?: number;
  className?: string;
}

export function QrCodeSvg({ value, sizePx = 192, className = '' }: QrSvgProps) {
  const qr = useMemo(() => {
    try {
      return generateQrCode(value);
    } catch {
      return null;
    }
  }, [value]);

  if (!qr) return null;

  const quietZone = 4;
  const total = qr.size + quietZone * 2;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${total} ${total}`}
      width={sizePx}
      height={sizePx}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`수업 참여 QR 코드 (${value})`}
      className={`rounded-2xl bg-white border border-[#dfd2bf] shadow-xs ${className}`}
    >
      <rect width={total} height={total} fill="#ffffff" />
      {qr.matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect
              key={`${r}-${c}`}
              x={c + quietZone}
              y={r + quietZone}
              width={1}
              height={1}
              fill="#2c251e"
            />
          ) : null
        )
      )}
    </svg>
  );
}

function downloadQrAsPng(joinUrl: string, code: string) {
  const qr = generateQrCode(joinUrl);
  const quietZone = 4;
  const totalModules = qr.size + quietZone * 2;
  const scale = Math.max(8, Math.floor(512 / totalModules));
  const canvasSize = totalModules * scale;

  const canvas = document.createElement('canvas');
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvasSize, canvasSize);

  ctx.fillStyle = '#2c251e';
  qr.matrix.forEach((row, r) => {
    row.forEach((dark, c) => {
      if (dark) {
        ctx.fillRect((c + quietZone) * scale, (r + quietZone) * scale, scale, scale);
      }
    });
  });

  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `시선_수업QR_${code}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 'image/png');
}

interface LessonQrCardProps {
  code: string;
  title?: string;
}

export function LessonQrCard({ code, title }: LessonQrCardProps) {
  const joinUrl = useLessonJoinUrl(code);
  const [copiedLink, setCopiedLink] = useState(false);
  const [projectorOpen, setProjectorOpen] = useState(false);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(joinUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <>
      <div className="bg-[#fdfbf7] border-2 border-[#dfd2bf] rounded-3xl p-5 md:p-6 max-w-md mx-auto space-y-4 shadow-xs">
        <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#8c6d46]">
          <Smartphone className="w-4 h-4" />
          <span>학생 스마트폰 QR 코드 입장</span>
        </div>

        <div className="flex justify-center">
          <QrCodeSvg value={joinUrl} sizePx={196} />
        </div>

        <div className="text-[11px] text-[#705e4e] bg-[#f7f0e6] px-3 py-2 rounded-xl border border-[#ebe0cf] break-all font-mono">
          {joinUrl}
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 bg-[#efe5d5] hover:bg-[#e2d3be] text-[#4a392b] text-xs px-3.5 py-2 rounded-xl font-bold border border-[#d8c8b4] transition-colors"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-[#3e683e]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? '참여 링크 복사됨!' : '참여 링크 복사'}
          </button>

          <button
            type="button"
            onClick={() => downloadQrAsPng(joinUrl, code)}
            className="inline-flex items-center gap-1.5 bg-[#efe5d5] hover:bg-[#e2d3be] text-[#4a392b] text-xs px-3.5 py-2 rounded-xl font-bold border border-[#d8c8b4] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            QR 이미지 저장
          </button>

          <button
            type="button"
            onClick={() => setProjectorOpen(true)}
            className="inline-flex items-center gap-1.5 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] text-xs px-3.5 py-2 rounded-xl font-bold transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#d8c4a9]" />
            교실 화면 확대
          </button>
        </div>
      </div>

      {projectorOpen && (
        <LessonQrModal
          code={code}
          title={title}
          onClose={() => setProjectorOpen(false)}
        />
      )}
    </>
  );
}

interface LessonQrModalProps {
  code: string;
  title?: string;
  onClose: () => void;
}

export function LessonQrModal({ code, title, onClose }: LessonQrModalProps) {
  const joinUrl = useLessonJoinUrl(code);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  return (
    <div
      className="fixed inset-0 bg-[#2c251e]/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in"
      onClick={onClose}
    >
      <div
        className="bg-[#fdfbf7] rounded-3xl border border-[#dfd2bf] shadow-2xl max-w-lg w-full p-6 md:p-8 text-center space-y-5 relative"
        onClick={e => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#efe5d5] hover:bg-[#e2d3be] text-[#4a392b] flex items-center justify-center"
          aria-label="닫기"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8c6d46] bg-[#faf4ea] px-3 py-1 rounded-full border border-[#ded1be]">
            <QrCode className="w-3.5 h-3.5" />
            교실 화면 안내용 QR 코드
          </div>
          {title && (
            <h3 className="text-lg md:text-xl font-bold text-[#2c251e] font-serif-kr pt-1">
              {title}
            </h3>
          )}
          <p className="text-xs text-[#7c6957]">
            스마트폰 카메라로 QR 코드를 스캔하면 별명 입력 화면으로 바로 이동합니다.
          </p>
        </div>

        <div className="flex justify-center py-2">
          <QrCodeSvg value={joinUrl} sizePx={280} />
        </div>

        <div className="bg-[#efe5d5] rounded-2xl p-4 border border-[#dfcca4]">
          <span className="text-[11px] font-semibold text-[#8c6d46] block">직접 입력 참여 코드</span>
          <div className="text-3xl font-mono font-extrabold tracking-widest text-[#2c251e] mt-1 select-all">
            {code}
          </div>
        </div>

        <div className="text-[11px] text-[#705e4e] bg-[#f7f0e6] px-3 py-2 rounded-xl border border-[#ebe0cf] break-all font-mono">
          {joinUrl}
        </div>

        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(code);
              setCopiedCode(true);
              setTimeout(() => setCopiedCode(false), 2000);
            }}
            className="inline-flex items-center gap-1.5 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] text-xs px-4 py-2.5 rounded-xl font-bold"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-green-300" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode ? '코드 복사됨' : '코드 복사'}
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(joinUrl);
              setCopiedLink(true);
              setTimeout(() => setCopiedLink(false), 2000);
            }}
            className="inline-flex items-center gap-1.5 bg-[#efe5d5] hover:bg-[#e2d3be] text-[#4a392b] text-xs px-4 py-2.5 rounded-xl font-bold border border-[#d8c8b4]"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-[#3e683e]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? '링크 복사됨' : '링크 복사'}
          </button>
          <button
            type="button"
            onClick={() => downloadQrAsPng(joinUrl, code)}
            className="inline-flex items-center gap-1.5 bg-[#efe5d5] hover:bg-[#e2d3be] text-[#4a392b] text-xs px-4 py-2.5 rounded-xl font-bold border border-[#d8c8b4]"
          >
            <Download className="w-3.5 h-3.5" />
            PNG 저장
          </button>
        </div>
      </div>
    </div>
  );
}
