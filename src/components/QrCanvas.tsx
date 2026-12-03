import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCanvas({ value, size = 148, label }: { value: string; size?: number; label: string }) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      color: {
        dark: '#1C1917',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="border border-[#E6E2D8] bg-white flex items-center justify-center text-xs text-[#57534E] font-mono"
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={label}
      width={size}
      height={size}
      className="border border-[#E6E2D8] bg-white p-1"
    />
  );
}
