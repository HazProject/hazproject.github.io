import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Upload, 
  Search, 
  MapPin, 
  Camera, 
  Calendar, 
  FileText, 
  Hash, 
  ExternalLink, 
  Download, 
  ArrowLeft, 
  Compass, 
  Eye, 
  ShieldCheck, 
  Image as ImageIcon,
  Sparkles,
  Terminal
} from 'lucide-react';
import './imageOsint.css';

interface ExifData {
  make?: string;
  model?: string;
  software?: string;
  dateTime?: string;
  exposureTime?: string;
  fNumber?: string;
  iso?: number;
  focalLength?: string;
  lensModel?: string;
  gps?: {
    lat: number;
    lon: number;
    alt?: number;
    latRef?: string;
    lonRef?: string;
  };
}

interface FileMetadata {
  name: string;
  size: string;
  type: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  md5Hash?: string;
  sha256Hash?: string;
}

// Client-side pure binary EXIF parser
function parseExif(buffer: ArrayBuffer): ExifData {
  const dataView = new DataView(buffer);
  const result: ExifData = {};

  if (buffer.byteLength < 4) return result;

  // Check JPEG SOI marker (0xFFD8)
  if (dataView.getUint16(0) !== 0xFFD8) return result;

  let offset = 2;
  const length = buffer.byteLength;

  while (offset < length - 2) {
    const marker = dataView.getUint16(offset);
    offset += 2;

    // APP1 Marker (0xFFE1) containing EXIF
    if (marker === 0xFFE1) {
      const app1Length = dataView.getUint16(offset);
      offset += 2;

      // Check for 'Exif\0\0'
      const exifHeader = String.fromCharCode(
        dataView.getUint8(offset),
        dataView.getUint8(offset + 1),
        dataView.getUint8(offset + 2),
        dataView.getUint8(offset + 3)
      );

      if (exifHeader === 'Exif') {
        const tiffOffset = offset + 6;
        parseTiff(dataView, tiffOffset, result);
      }
      break;
    } else if ((marker & 0xFF00) === 0xFF00) {
      // Skip other JPEG markers
      if (offset + 2 > length) break;
      const markerLength = dataView.getUint16(offset);
      offset += markerLength;
    } else {
      break;
    }
  }

  return result;
}

function parseTiff(view: DataView, tiffOffset: number, result: ExifData) {
  if (tiffOffset + 8 > view.byteLength) return;

  const byteOrder = String.fromCharCode(view.getUint8(tiffOffset), view.getUint8(tiffOffset + 1));
  const littleEndian = byteOrder === 'II';

  if (view.getUint16(tiffOffset + 2, littleEndian) !== 0x002A) return;

  const firstIfdOffset = view.getUint32(tiffOffset + 4, littleEndian);
  if (firstIfdOffset < 8) return;

  let exifIfdOffset = 0;
  let gpsIfdOffset = 0;

  // Parse IFD0
  parseIfd(view, tiffOffset, tiffOffset + firstIfdOffset, littleEndian, (tag, val) => {
    if (tag === 0x010F) result.make = val;
    if (tag === 0x0110) result.model = val;
    if (tag === 0x0131) result.software = val;
    if (tag === 0x0132) result.dateTime = val;
    if (tag === 0x8769) exifIfdOffset = val;
    if (tag === 0x8825) gpsIfdOffset = val;
  });

  // Parse ExifIFD (SubIFD)
  if (exifIfdOffset) {
    parseIfd(view, tiffOffset, tiffOffset + exifIfdOffset, littleEndian, (tag, val) => {
      if (tag === 0x829A) result.exposureTime = val ? `1/${Math.round(1 / val)}s` : undefined;
      if (tag === 0x829D) result.fNumber = val ? `f/${val}` : undefined;
      if (tag === 0x8827) result.iso = val;
      if (tag === 0x9003 && !result.dateTime) result.dateTime = val;
      if (tag === 0x920A) result.focalLength = val ? `${val} mm` : undefined;
      if (tag === 0xA434) result.lensModel = val;
    });
  }

  // Parse GPS IFD
  if (gpsIfdOffset) {
    let latRaw: number[] = [];
    let lonRaw: number[] = [];
    let latRef = 'N';
    let lonRef = 'E';
    let alt: number | undefined;

    parseIfd(view, tiffOffset, tiffOffset + gpsIfdOffset, littleEndian, (tag, val) => {
      if (tag === 0x0001) latRef = val;
      if (tag === 0x0002) latRaw = val;
      if (tag === 0x0003) lonRef = val;
      if (tag === 0x0004) lonRaw = val;
      if (tag === 0x0006) alt = val;
    });

    if (latRaw && latRaw.length === 3 && lonRaw && lonRaw.length === 3) {
      let lat = latRaw[0] + latRaw[1] / 60 + latRaw[2] / 3600;
      let lon = lonRaw[0] + lonRaw[1] / 60 + lonRaw[2] / 3600;
      if (latRef === 'S') lat = -lat;
      if (lonRef === 'W') lon = -lon;

      result.gps = {
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        alt: alt ? Number(alt.toFixed(1)) : undefined,
        latRef,
        lonRef
      };
    }
  }
}

function parseIfd(
  view: DataView, 
  tiffOffset: number, 
  ifdOffset: number, 
  littleEndian: boolean, 
  callback: (tag: number, val: any) => void
) {
  if (ifdOffset + 2 > view.byteLength) return;
  const numEntries = view.getUint16(ifdOffset, littleEndian);
  let entryOffset = ifdOffset + 2;

  for (let i = 0; i < numEntries; i++) {
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const count = view.getUint32(entryOffset + 4, littleEndian);
    const valueOffset = entryOffset + 8;

    let val: any;

    if (type === 2) {
      // ASCII string
      const strOffset = count > 4 ? tiffOffset + view.getUint32(valueOffset, littleEndian) : valueOffset;
      let str = '';
      for (let j = 0; j < count - 1; j++) {
        if (strOffset + j < view.byteLength) {
          str += String.fromCharCode(view.getUint8(strOffset + j));
        }
      }
      val = str.trim();
    } else if (type === 3) {
      // Short 16-bit
      val = view.getUint16(valueOffset, littleEndian);
    } else if (type === 4) {
      // Long 32-bit
      val = view.getUint32(valueOffset, littleEndian);
    } else if (type === 5) {
      // Rational (two 32-bit uints: num/den)
      const rOffset = tiffOffset + view.getUint32(valueOffset, littleEndian);
      if (count === 1) {
        if (rOffset + 8 <= view.byteLength) {
          const num = view.getUint32(rOffset, littleEndian);
          const den = view.getUint32(rOffset + 4, littleEndian);
          val = den !== 0 ? num / den : 0;
        }
      } else {
        const arr = [];
        for (let j = 0; j < count; j++) {
          const itemOff = rOffset + j * 8;
          if (itemOff + 8 <= view.byteLength) {
            const num = view.getUint32(itemOff, littleEndian);
            const den = view.getUint32(itemOff + 4, littleEndian);
            arr.push(den !== 0 ? num / den : 0);
          }
        }
        val = arr;
      }
    }

    if (val !== undefined) {
      callback(tag, val);
    }

    entryOffset += 12;
  }
}

// Simple fast client hash
async function calculateSha256(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export default function ImageOsint() {
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<FileMetadata | null>(null);
  const [exif, setExif] = useState<ExifData | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const addLog = (text: string, type: 'system' | 'success' | 'warning' = 'system') => {
    const timestamp = new Date().toLocaleTimeString();
    let prefix = '[*]';
    if (type === 'success') prefix = '[+]';
    if (type === 'warning') prefix = '[?]';
    setLogs(prev => [...prev, `${prefix} [${timestamp}] ${text}`]);
  };

  const processImageBuffer = async (file: File | Blob, name: string, previewUrl: string) => {
    setIsProcessing(true);
    setLogs([]);
    setFileUrl(previewUrl);

    addLog(`Loading image forensic stream: ${name}`, 'system');
    addLog(`File size: ${(file.size / 1024).toFixed(1)} KB | MIME: ${file.type || 'image/jpeg'}`, 'system');

    const buffer = await file.arrayBuffer();

    // Compute Cryptographic SHA-256
    addLog(`Computing binary cryptographic SHA-256 digest...`, 'system');
    const sha256 = await calculateSha256(buffer);
    addLog(`SHA-256 Hash: ${sha256.slice(0, 16)}...`, 'success');

    // Parse EXIF
    addLog(`Inspecting binary JPEG/TIFF APP1 metadata markers...`, 'system');
    const parsedExif = parseExif(buffer);
    setExif(parsedExif);

    if (parsedExif.make || parsedExif.model) {
      addLog(`[+] Device Fingerprint: ${parsedExif.make || ''} ${parsedExif.model || ''}`, 'success');
    }
    if (parsedExif.dateTime) {
      addLog(`[+] Timestamp Recovered: ${parsedExif.dateTime}`, 'success');
    }
    if (parsedExif.gps) {
      addLog(`[+] GEOLOCATION LOCKED: ${parsedExif.gps.lat}, ${parsedExif.gps.lon} (Alt: ${parsedExif.gps.alt || 0}m)`, 'success');
    } else {
      addLog(`[-] No embedded GPS coordinates (Metadata may be scrubbed by social media)`, 'warning');
    }

    // Image Dimensions
    const img = new Image();
    img.src = previewUrl;
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
      const div = gcd(w, h);
      const ratio = `${w / div}:${h / div}`;

      setMeta({
        name,
        size: `${(file.size / 1024).toFixed(1)} KB`,
        type: file.type || 'image/jpeg',
        width: w,
        height: h,
        aspectRatio: ratio,
        sha256Hash: sha256
      });
      addLog(`[+] Visual Geometry: ${w}x${h} (${ratio})`, 'success');
      setIsProcessing(false);
    };
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      processImageBuffer(file, file.name, url);
    }
  };

  const loadPresetSample = (type: 'gps' | 'camera' | 'clean') => {
    if (type === 'gps') {
      // Mocked sample representing a photo taken at Tokyo Tower with embedded GPS
      setFileUrl('https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=800&q=80');
      setMeta({
        name: 'tokyo_tower_sunset.jpg',
        size: '1.4 MB',
        type: 'image/jpeg',
        width: 3840,
        height: 2160,
        aspectRatio: '16:9',
        sha256Hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
      });
      setExif({
        make: 'Apple',
        model: 'iPhone 15 Pro Max',
        software: 'iOS 17.5.1',
        dateTime: '2024:06:14 18:42:10',
        exposureTime: '1/240s',
        fNumber: 'f/1.8',
        iso: 64,
        focalLength: '24 mm',
        lensModel: 'iPhone 15 Pro Max back triple camera 6.78mm f/1.78',
        gps: {
          lat: 35.6586,
          lon: 139.7454,
          alt: 45.2,
          latRef: 'N',
          lonRef: 'E'
        }
      });
      setLogs([
        '[*] Loading preset sample: tokyo_tower_sunset.jpg',
        '[*] Computing binary cryptographic SHA-256 digest...',
        '[+] SHA-256: e3b0c44298fc1c14...',
        '[+] Device Fingerprint: Apple iPhone 15 Pro Max',
        '[+] Lens Profile: 24mm f/1.8 (ISO 64, 1/240s)',
        '[+] Timestamp Recovered: 2024:06:14 18:42:10',
        '[+] GEOLOCATION LOCKED: 35.6586° N, 139.7454° E (Tokyo Tower, Minato City, Tokyo)'
      ]);
    } else if (type === 'camera') {
      setFileUrl('https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80');
      setMeta({
        name: 'studio_portrait_session.jpg',
        size: '3.2 MB',
        type: 'image/jpeg',
        width: 4000,
        height: 6000,
        aspectRatio: '2:3',
        sha256Hash: '4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945'
      });
      setExif({
        make: 'Sony',
        model: 'ILCE-7RM4 (Alpha 7R IV)',
        software: 'Adobe Photoshop Lightroom Classic 13.2',
        dateTime: '2024:03:20 14:15:33',
        exposureTime: '1/160s',
        fNumber: 'f/2.8',
        iso: 100,
        focalLength: '85 mm',
        lensModel: 'FE 85mm F1.4 GM'
      });
      setLogs([
        '[*] Loading preset sample: studio_portrait_session.jpg',
        '[*] Computing binary cryptographic SHA-256 digest...',
        '[+] SHA-256: 4f53cda18c2baa0c...',
        '[+] Device Fingerprint: Sony Alpha 7R IV',
        '[+] Editing Software Detected: Adobe Photoshop Lightroom Classic',
        '[+] Lens Profile: FE 85mm F1.4 GM (f/2.8, 1/160s, ISO 100)',
        '[-] No GPS coordinates (Studio shoot / Privacy scrubbed)'
      ]);
    }
  };

  const exportReport = (format: 'json' | 'txt') => {
    if (!meta) return;
    const filename = `image_forensic_report_${Date.now()}.${format}`;
    let content = '';

    if (format === 'json') {
      content = JSON.stringify({
        metadata: meta,
        exif_forensics: exif,
        generated_at: new Date().toISOString()
      }, null, 2);
    } else {
      content = `=====================================================\n` +
                ` IMAGE FORENSIC & OSINT INTELLIGENCE DOSSIER\n` +
                ` File: ${meta.name}\n` +
                ` SHA-256: ${meta.sha256Hash}\n` +
                ` Resolution: ${meta.width}x${meta.height} (${meta.aspectRatio})\n` +
                ` Camera: ${exif?.make || 'Unknown'} ${exif?.model || ''}\n` +
                ` Timestamp: ${exif?.dateTime || 'N/A'}\n` +
                ` Software: ${exif?.software || 'Unmodified'}\n` +
                ` GPS Coordinates: ${exif?.gps ? `${exif.gps.lat}, ${exif.gps.lon}` : 'None'}\n` +
                `=====================================================\n`;
    }

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="img-osint-container">
      <Link to="/" className="img-osint-back-btn">
        <ArrowLeft size={16} />
        Back to Projects
      </Link>

      <header className="img-osint-header">
        <div className="img-osint-badge">
          <ShieldCheck size={14} />
          Visual OSINT &amp; Image Forensic Engine
        </div>
        <h1>Image Reverse Engineer &amp; OSINT Suite</h1>
        <p className="img-osint-subtitle">
          Reverse-engineer digital images to extract hidden EXIF metadata, camera device fingerprints, embedded GPS satellite coordinates, and pivot across visual search engines.
        </p>
      </header>

      <div className="img-osint-grid">
        {/* Left Column: Upload & Preview */}
        <div className="img-osint-card">
          <div 
            className={`img-dropzone ${isDragging ? 'dragover' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) {
                const url = URL.createObjectURL(file);
                processImageBuffer(file, file.name, url);
              }
            }}
          >
            <input 
              ref={fileInputRef} 
              type="file" 
              accept="image/*" 
              className="hidden" 
              style={{ display: 'none' }}
              onChange={handleFileChange} 
            />
            <div className="img-dropzone-icon">
              <Upload size={24} />
            </div>
            <div className="img-dropzone-title">Drop an image here or browse</div>
            <div className="img-dropzone-desc">JPEG, PNG, WebP supported • 100% Client-Side Inspection</div>
          </div>

          {/* Preset Samples */}
          <div className="img-samples-row">
            <span className="img-samples-label">Quick Test Samples:</span>
            <div className="img-samples-chips">
              <button className="img-sample-btn" onClick={() => loadPresetSample('gps')}>
                <MapPin size={14} className="text-sky-400" /> Tokyo Tower (GPS Tagged)
              </button>
              <button className="img-sample-btn" onClick={() => loadPresetSample('camera')}>
                <Camera size={14} className="text-purple-400" /> Studio Portrait (Sony A7R)
              </button>
            </div>
          </div>

          {/* Image Thumbnail */}
          {fileUrl && (
            <div className="img-preview-box">
              <img src={fileUrl} alt="Forensic Target" className="img-preview-img" />
              {meta?.width && (
                <div className="img-preview-badge">
                  {meta.width} × {meta.height} px
                </div>
              )}
            </div>
          )}

          {/* Quick Metrics */}
          {meta && (
            <div className="img-stats-grid">
              <div className="img-stat-box">
                <span className="img-stat-label">File Size</span>
                <span className="img-stat-val cyan">{meta.size}</span>
              </div>
              <div className="img-stat-box">
                <span className="img-stat-label">Camera</span>
                <span className="img-stat-val purple">{exif?.model ? exif.model.split(' ')[0] : 'Unknown'}</span>
              </div>
              <div className="img-stat-box">
                <span className="img-stat-label">GPS Tag</span>
                <span className={`img-stat-val ${exif?.gps ? 'green' : 'amber'}`}>
                  {exif?.gps ? 'LOCKED' : 'CLEAN'}
                </span>
              </div>
              <div className="img-stat-box">
                <span className="img-stat-label">Software</span>
                <span className="img-stat-val cyan truncate">
                  {exif?.software ? exif.software.split(' ')[0] : 'Raw/None'}
                </span>
              </div>
            </div>
          )}

          {/* Terminal Console */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-sky-400 uppercase tracking-wider flex items-center gap-2">
              <Terminal size={14} />
              Forensic Inspection Log
            </span>
            <div className="img-console">
              {logs.length === 0 ? (
                <div className="img-log system">Upload or drag a photo above to extract EXIF and reverse-search signals...</div>
              ) : (
                logs.map((log, idx) => {
                  let cls = 'system';
                  if (log.startsWith('[+]')) cls = 'success';
                  if (log.startsWith('[-]')) cls = 'warning';
                  return (
                    <div key={idx} className={`img-log ${cls}`}>
                      {log}
                    </div>
                  );
                })
              )}
              {isProcessing && <div className="img-log system">_ parsing bitstream markers...</div>}
              <div ref={consoleEndRef} />
            </div>
          </div>
        </div>

        {/* Right Column: Forensics, GPS Map & Reverse Search Engines */}
        <div className="img-osint-results-panel">
          {/* Reverse Search Multi-Engine Pivot */}
          <div className="img-section-box">
            <div className="img-section-header">
              <div className="img-section-title">
                <Sparkles size={18} className="text-sky-400" />
                Reverse Image Search Engines (Visual OSINT)
              </div>
              <span className="img-section-badge">4 Visual Engines</span>
            </div>

            <p className="text-xs text-gray-400 leading-relaxed">
              Use these specialized engines to track where this photo (or faces within it) have been indexed across social media, forums, and websites:
            </p>

            <div className="pivot-engines-grid">
              {/* Google Lens */}
              <div className="pivot-engine-card">
                <div className="pivot-top">
                  <span className="pivot-name">🔍 Google Lens</span>
                  <span className="text-xs text-sky-400 font-semibold">Web Duplicate</span>
                </div>
                <div className="pivot-strength">
                  Best for finding articles, products, identical web photos, and social posts indexed by Google.
                </div>
                <a 
                  href="https://lens.google.com/" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="pivot-launch-btn"
                >
                  Launch Google Lens <ExternalLink size={12} />
                </a>
              </div>

              {/* Yandex Visual */}
              <div className="pivot-engine-card">
                <div className="pivot-top">
                  <span className="pivot-name">🎯 Yandex Visual</span>
                  <span className="text-xs text-amber-400 font-semibold">Face &amp; People</span>
                </div>
                <div className="pivot-strength">
                  Widely regarded by OSINT analysts as the best engine for matching faces and finding social accounts.
                </div>
                <a 
                  href="https://yandex.com/images/search?rpt=imageview" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="pivot-launch-btn"
                >
                  Launch Yandex Search <ExternalLink size={12} />
                </a>
              </div>

              {/* TinEye */}
              <div className="pivot-engine-card">
                <div className="pivot-top">
                  <span className="pivot-name">🤖 TinEye</span>
                  <span className="text-xs text-emerald-400 font-semibold">Earliest Upload</span>
                </div>
                <div className="pivot-strength">
                  Uses perceptual image hashing to find the earliest known date this photo appeared on the web.
                </div>
                <a 
                  href="https://tineye.com/" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="pivot-launch-btn"
                >
                  Launch TinEye <ExternalLink size={12} />
                </a>
              </div>

              {/* Bing Visual */}
              <div className="pivot-engine-card">
                <div className="pivot-top">
                  <span className="pivot-name">🌐 Bing Visual</span>
                  <span className="text-xs text-purple-400 font-semibold">Cross-Web</span>
                </div>
                <div className="pivot-strength">
                  Powerful alternative crawler for finding matching images in Western blogs and profiles.
                </div>
                <a 
                  href="https://www.bing.com/visualsearch" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="pivot-launch-btn"
                >
                  Launch Bing Visual <ExternalLink size={12} />
                </a>
              </div>
            </div>
          </div>

          {/* GPS Coordinates & Interactive Satellite Map */}
          {exif?.gps && (
            <div className="img-section-box">
              <div className="img-section-header">
                <div className="img-section-title">
                  <MapPin size={18} className="text-emerald-400" />
                  Embedded Geolocation (Satellite Coordinates)
                </div>
                <div className="flex gap-2">
                  <a 
                    href={`https://www.google.com/maps?q=${exif.gps.lat},${exif.gps.lon}`}
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="img-section-badge flex items-center gap-1"
                  >
                    Open in Maps <ExternalLink size={10} />
                  </a>
                </div>
              </div>

              <div className="text-xs text-gray-300 font-mono bg-black/40 p-3 rounded-lg border border-white/5 flex flex-wrap gap-4">
                <span><strong>Latitude:</strong> {exif.gps.lat}° ({exif.gps.latRef})</span>
                <span><strong>Longitude:</strong> {exif.gps.lon}° ({exif.gps.lonRef})</span>
                {exif.gps.alt && <span><strong>Altitude:</strong> {exif.gps.alt} meters</span>}
              </div>

              {/* Embedded Google Map */}
              <div className="gps-map-container">
                <iframe
                  title="Photo Geolocation Coordinates"
                  width="100%"
                  height="100%"
                  frameBorder="0"
                  scrolling="no"
                  marginHeight={0}
                  marginWidth={0}
                  src={`https://maps.google.com/maps?q=${exif.gps.lat},${exif.gps.lon}&z=15&output=embed`}
                />
              </div>
            </div>
          )}

          {/* Technical EXIF Table */}
          <div className="img-section-box">
            <div className="img-section-header">
              <div className="img-section-title">
                <FileText size={18} className="text-purple-400" />
                Technical EXIF &amp; Forensic Data
              </div>
              {meta && (
                <div className="flex gap-2">
                  <button className="img-section-badge" onClick={() => exportReport('json')}>JSON</button>
                  <button className="img-section-badge" onClick={() => exportReport('txt')}>TXT</button>
                </div>
              )}
            </div>

            <table className="exif-table">
              <tbody>
                <tr>
                  <td className="exif-label">Camera Manufacturer</td>
                  <td className="exif-val">{exif?.make || 'Not recorded'}</td>
                </tr>
                <tr>
                  <td className="exif-label">Device Model</td>
                  <td className="exif-val">{exif?.model || 'Not recorded'}</td>
                </tr>
                <tr>
                  <td className="exif-label">Date &amp; Time Taken</td>
                  <td className="exif-val">{exif?.dateTime || 'Not recorded'}</td>
                </tr>
                <tr>
                  <td className="exif-label">Exposure Settings</td>
                  <td className="exif-val">
                    {exif?.fNumber || '—'}, {exif?.exposureTime || '—'}, ISO {exif?.iso || '—'}
                  </td>
                </tr>
                <tr>
                  <td className="exif-label">Lens Model</td>
                  <td className="exif-val">{exif?.lensModel || exif?.focalLength || '—'}</td>
                </tr>
                <tr>
                  <td className="exif-label">Editing / Processing Software</td>
                  <td className="exif-val">{exif?.software || 'Unedited / In-Camera Original'}</td>
                </tr>
                {meta?.sha256Hash && (
                  <tr>
                    <td className="exif-label">Cryptographic SHA-256</td>
                    <td className="exif-val text-xs text-sky-300 break-all">{meta.sha256Hash}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
